import { Task } from '../models/Task.js';
import { Submission } from '../models/Submission.js';
import { Review } from '../models/Review.js';
import { Company } from '../models/Company.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { ProjectMembership } from '../models/ProjectMembership.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { createNotification, notifyMany } from '../utils/notify.js';
import {
  canReviewTaskSubmission,
  canViewSubmission,
  getAccessibleProjectIds,
  getDirectOversightProjectIds,
  getUserTeamContext,
} from '../utils/permissions.js';

export async function createSubmission(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const task = await Task.findOne({ _id: req.params.id, companyId }).lean();
    if (!task) return next(Errors.notFound('Task not found'));

    if (task.assignedTo.toString() !== req.auth.user._id.toString()) {
      return next(Errors.forbidden('You can only submit work for tasks assigned to you'));
    }

    if (task.status === 'completed') {
      return next(Errors.badRequest('This task has already been approved and completed'));
    }
    if (task.status === 'under_review') {
      return next(
        Errors.conflict(
          'A submission for this task is already under review. Wait for the Team Lead decision.'
        )
      );
    }

    const { workSummary, deliverableNotes, deliverableLinks } = req.body;
    const companyDoc = await Company.findById(companyId).select('settings').lean();
    const requireLinks = Boolean(
      companyDoc?.settings?.requireSubmissionLinks ?? req.auth.company?.settings?.requireSubmissionLinks
    );
    if (requireLinks && (!Array.isArray(deliverableLinks) || deliverableLinks.length === 0)) {
      return next(
        Errors.validation('At least one valid deliverable link is required by company settings', [
          {
            field: 'deliverableLinks',
            message: 'At least one valid deliverable link is required by company settings',
          },
        ])
      );
    }

    const previousStatus = task.status;
    const previousProgress = task.progressPercent ?? 0;

    // Atomically claim the task transition so concurrent submissions cannot both proceed
    const claimedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        companyId,
        assignedTo: req.auth.user._id,
        status: { $nin: ['under_review', 'completed'] },
      },
      {
        $set: {
          status: 'under_review',
          progressPercent: 100,
        },
      },
      { new: true }
    );

    if (!claimedTask) {
      const latest = await Task.findOne({ _id: task._id, companyId }).lean();
      if (!latest) return next(Errors.notFound('Task not found'));
      if (latest.status === 'completed') {
        return next(Errors.badRequest('This task has already been approved and completed'));
      }
      return next(
        Errors.conflict(
          'A submission for this task is already under review. Wait for the Team Lead decision.'
        )
      );
    }

    let submission;
    let revisionNumber;
    try {
      const latestSub = await Submission.findOne({ companyId, taskId: task._id })
        .sort({ revisionNumber: -1 })
        .select('revisionNumber')
        .lean();
      revisionNumber = (latestSub?.revisionNumber || 0) + 1;

      submission = await Submission.create({
        companyId,
        taskId: task._id,
        projectId: task.projectId,
        teamId: task.teamId || null,
        employeeId: req.auth.user._id,
        revisionNumber,
        workSummary,
        deliverableNotes,
        deliverableLinks,
        status: 'submitted',
        submittedAt: new Date(),
      });
    } catch (createErr) {
      // Revert task status if creating the submission fails
      await Task.updateOne(
        { _id: task._id, companyId, status: 'under_review' },
        { $set: { status: previousStatus, progressPercent: previousProgress } }
      ).catch(() => {});
      if (createErr?.code === 11000) {
        return next(
          Errors.conflict('A concurrent submission conflict occurred. Please retry if needed.')
        );
      }
      return next(createErr);
    }

    // Notify Team Leads of the task's team (or explicit direct project leads when teamId is null)
    let leadIds = [];
    if (task.teamId) {
      const leads = await TeamMembership.find({
        companyId,
        teamId: task.teamId,
        teamRole: 'team_lead',
        status: 'active',
      })
        .select('userId')
        .lean();
      leadIds = leads.map((l) => l.userId);
    } else {
      const directLeads = await ProjectMembership.find({
        companyId,
        projectId: task.projectId,
        targetType: 'user',
        projectRole: 'lead',
        status: 'active',
      })
        .select('userId')
        .lean();
      leadIds = directLeads.map((l) => l.userId);
    }

    await notifyMany(
      leadIds.filter((id) => id.toString() !== req.auth.user._id.toString()),
      {
        companyId,
        type: 'submission_received',
        title: `Submission ready for review: ${task.taskCode}`,
        message: `${req.auth.user.name} submitted revision #${revisionNumber} for "${task.title}".`,
        resourceType: 'Submission',
        resourceId: submission._id,
      }
    );

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'submission.created',
      resourceType: 'Submission',
      resourceId: submission._id,
      metadata: { taskId: task._id, taskCode: task.taskCode, revisionNumber },
    });

    return sendSuccess(res, { submission }, 'Work submitted for Team Lead review', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listSubmissions(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const companyId = req.auth.companyId;
    const accessibleProjectIds = await getAccessibleProjectIds(req.auth);
    const { teamIds, teamRoleMap } = getUserTeamContext(req.auth);

    const filter = {
      companyId,
      projectId: { $in: accessibleProjectIds },
    };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.taskId) filter.taskId = req.query.taskId;

    if (req.query.scope === 'mine') {
      filter.employeeId = req.auth.user._id;
    } else if (req.auth.role !== 'company_admin') {
      // Non-admins see their own submissions, submissions in teams where they hold lead/manager role,
      // or null-team submissions ONLY on projects where they hold explicit direct project oversight.
      const oversightTeamIds = teamIds.filter((tid) =>
        ['team_lead', 'manager'].includes(teamRoleMap.get(tid.toString()))
      );
      const directOversightProjectIds = await getDirectOversightProjectIds(req.auth);
      const orClauses = [{ employeeId: req.auth.user._id }];
      if (oversightTeamIds.length > 0) {
        orClauses.push({ teamId: { $in: oversightTeamIds } });
      }
      if (directOversightProjectIds.length > 0) {
        orClauses.push({ teamId: null, projectId: { $in: directOversightProjectIds } });
      }
      filter.$or = orClauses;
    }

    const [submissions, total] = await Promise.all([
      Submission.find(filter)
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('taskId', 'title taskCode status priority dueDate')
        .populate('projectId', 'name code')
        .populate('teamId', 'name')
        .populate('employeeId', 'name email')
        .lean(),
      Submission.countDocuments(filter),
    ]);

    const subIds = submissions.map((s) => s._id);
    const [reviews, directLeadMemberships] = await Promise.all([
      Review.find({ companyId, submissionId: { $in: subIds } })
        .sort({ reviewedAt: -1 })
        .populate('reviewerId', 'name email')
        .lean(),
      ProjectMembership.find({
        companyId,
        status: 'active',
        targetType: 'user',
        userId: req.auth.user._id,
        projectRole: 'lead',
      })
        .select('projectId')
        .lean(),
    ]);

    const directLeadProjectIds = new Set(directLeadMemberships.map((m) => m.projectId.toString()));

    const reviewMap = new Map();
    for (const r of reviews) {
      const sid = r.submissionId.toString();
      if (!reviewMap.has(sid)) reviewMap.set(sid, []);
      reviewMap.get(sid).push(r);
    }

    const myId = req.auth.user._id.toString();
    const enriched = submissions.map((s) => {
      const submitterId = (s.employeeId?._id || s.employeeId)?.toString();
      const teamIdStr = (s.teamId?._id || s.teamId)?.toString();
      const projectIdStr = (s.projectId?._id || s.projectId)?.toString();
      const canReview =
        s.status === 'submitted' &&
        submitterId !== myId &&
        (teamIdStr
          ? teamRoleMap.get(teamIdStr) === 'team_lead'
          : Boolean(projectIdStr && directLeadProjectIds.has(projectIdStr)));

      return {
        ...s,
        canReview,
        reviews: reviewMap.get(s._id.toString()) || [],
      };
    });

    return sendSuccess(res, { submissions: enriched }, 'Submissions retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSubmissionById(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const submission = await Submission.findOne({ _id: req.params.id, companyId })
      .populate('taskId', 'title taskCode status priority dueDate teamId projectId')
      .populate('projectId', 'name code')
      .populate('teamId', 'name')
      .populate('employeeId', 'name email')
      .lean();

    if (!submission) return next(Errors.notFound('Submission not found'));

    const allowed = await canViewSubmission(req.auth, submission);
    if (!allowed) {
      return next(Errors.forbidden('You are not authorized to view this submission'));
    }

    const reviews = await Review.find({ companyId, submissionId: submission._id })
      .sort({ reviewedAt: -1 })
      .populate('reviewerId', 'name email')
      .lean();

    return sendSuccess(res, { submission: { ...submission, reviews } });
  } catch (err) {
    return next(err);
  }
}

export async function reviewSubmission(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const { decision, comments } = req.body;

    const submission = await Submission.findOne({ _id: req.params.id, companyId });
    if (!submission) return next(Errors.notFound('Submission not found'));

    const task = await Task.findOne({ _id: submission.taskId, companyId });
    if (!task) return next(Errors.notFound('Associated task not found'));

    const allowedToReview = await canReviewTaskSubmission(
      req.auth,
      task,
      submission.employeeId,
      submission
    );
    if (!allowedToReview) {
      return next(
        Errors.forbidden(
          'Only an authorized Team Lead for this team/project (and never the submitting employee) can review this submission'
        )
      );
    }

    // Atomic transition ensures a submission revision cannot be reviewed twice concurrently
    const updatedSubmission = await Submission.findOneAndUpdate(
      { _id: submission._id, companyId, status: 'submitted' },
      { $set: { status: decision } },
      { new: true }
    );

    if (!updatedSubmission) {
      return next(
        Errors.conflict(
          `This submission has already been reviewed (status: ${submission.status})`
        )
      );
    }

    const review = await Review.create({
      companyId,
      submissionId: submission._id,
      taskId: task._id,
      reviewerId: req.auth.user._id,
      decision,
      comments,
      submissionRevision: submission.revisionNumber,
      reviewedAt: new Date(),
    });

    if (decision === 'approved') {
      task.status = 'completed';
      task.completedAt = new Date();
      task.progressPercent = 100;
    } else {
      task.status = 'revision_required';
      task.completedAt = null;
    }
    await task.save();

    await createNotification({
      companyId,
      recipientId: submission.employeeId,
      type: decision === 'approved' ? 'submission_approved' : 'submission_revision_requested',
      title:
        decision === 'approved'
          ? `Submission approved: ${task.taskCode}`
          : `Revision requested: ${task.taskCode}`,
      message:
        decision === 'approved'
          ? `Your work for "${task.title}" (rev #${submission.revisionNumber}) was approved by ${req.auth.user.name}.`
          : `${req.auth.user.name} requested revisions on "${task.title}": ${comments}`,
      resourceType: 'Task',
      resourceId: task._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'submission.reviewed',
      resourceType: 'Submission',
      resourceId: submission._id,
      metadata: {
        taskId: task._id,
        decision,
        submissionRevision: submission.revisionNumber,
      },
    });

    return sendSuccess(
      res,
      { submission: updatedSubmission, review, taskStatus: task.status },
      decision === 'approved' ? 'Submission approved' : 'Revision requested'
    );
  } catch (err) {
    return next(err);
  }
}
