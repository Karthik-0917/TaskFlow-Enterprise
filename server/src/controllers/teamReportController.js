import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { TeamReport } from '../models/TeamReport.js';
import { ReportReview } from '../models/ReportReview.js';
import { Task } from '../models/Task.js';
import { Submission } from '../models/Submission.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { createNotification, notifyMany } from '../utils/notify.js';
import { getCompanyTodayUTC, resolveTimeZone, toDateOnlyUTC } from '../utils/dates.js';
import { getUserTeamContext, isTeamRole } from '../utils/permissions.js';

async function computeTeamMetricsSnapshot(companyId, teamId, timeZone = 'UTC') {
  const companyToday = getCompanyTodayUTC(timeZone);
  const [totalTasks, completedTasks, overdueTasks, approvedSubmissions] = await Promise.all([
    Task.countDocuments({ companyId, teamId }),
    Task.countDocuments({ companyId, teamId, status: 'completed' }),
    Task.countDocuments({ companyId, teamId, status: { $ne: 'completed' }, dueDate: { $lt: companyToday } }),
    Submission.countDocuments({ companyId, teamId, status: 'approved' }),
  ]);
  return { totalTasks, completedTasks, overdueTasks, approvedSubmissions };
}

export async function createTeamReport(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const { teamId, title, reportPeriodStart, reportPeriodEnd, content } = req.body;

    const team = await Team.findOne({ _id: teamId, companyId, status: 'active' }).lean();
    if (!team) return next(Errors.notFound('Team not found in this company'));

    if (!isTeamRole(req.auth, teamId, ['team_lead'])) {
      return next(Errors.forbidden('Only an active Team Lead for this team can create team reports'));
    }

    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const parsedStart = toDateOnlyUTC(reportPeriodStart, companyTz);
    const parsedEnd = toDateOnlyUTC(reportPeriodEnd, companyTz);
    if (parsedEnd < parsedStart) {
      return next(
        Errors.validation('Report period end date must be on or after period start date')
      );
    }

    const metricsSnapshot = await computeTeamMetricsSnapshot(companyId, teamId, companyTz);

    const report = await TeamReport.create({
      companyId,
      teamId,
      createdBy: req.auth.user._id,
      title,
      reportPeriodStart: parsedStart,
      reportPeriodEnd: parsedEnd,
      revisionNumber: 1,
      content: {
        ...content,
        metricsSnapshot,
      },
      status: 'draft',
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_report.created',
      resourceType: 'TeamReport',
      resourceId: report._id,
      metadata: { teamId, title, revisionNumber: 1 },
    });

    return sendSuccess(res, { report }, 'Team report draft created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listTeamReports(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const companyId = req.auth.companyId;
    const filter = { companyId };

    if (req.auth.role !== 'company_admin') {
      const { teamIds } = getUserTeamContext(req.auth);
      filter.teamId = { $in: teamIds };
    }

    if (req.query.teamId) {
      if (req.auth.role !== 'company_admin') {
        const { teamRoleMap } = getUserTeamContext(req.auth);
        if (!teamRoleMap.has(req.query.teamId.toString())) {
          return next(Errors.forbidden('You do not belong to this team'));
        }
      }
      filter.teamId = req.query.teamId;
    }

    if (req.query.status) filter.status = req.query.status;

    const [reports, total, statusAgg] = await Promise.all([
      TeamReport.find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('teamId', 'name')
        .populate('createdBy', 'name email')
        .populate('approvedBy', 'name email')
        .populate('lastDecisionBy', 'name email')
        .lean(),
      TeamReport.countDocuments(filter),
      TeamReport.aggregate([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const statusMap = new Map(statusAgg.map((s) => [s._id, s.count]));

    return sendSuccess(res, { reports }, 'Team reports retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      summary: {
        pendingCount: statusMap.get('pending_review') || 0,
        approvedCount: statusMap.get('approved') || 0,
        revisionCount: statusMap.get('revision_requested') || 0,
        draftCount: statusMap.get('draft') || 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTeamReportById(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const report = await TeamReport.findOne({ _id: req.params.id, companyId })
      .populate('teamId', 'name description')
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email')
      .populate('lastDecisionBy', 'name email')
      .lean();

    if (!report) return next(Errors.notFound('Team report not found'));

    if (req.auth.role !== 'company_admin') {
      const { teamRoleMap } = getUserTeamContext(req.auth);
      if (!teamRoleMap.has(report.teamId._id.toString())) {
        return next(Errors.forbidden('You are not authorized to view this team report'));
      }
    }

    const reviews = await ReportReview.find({ companyId, reportId: report._id })
      .sort({ reportRevision: -1, reviewedAt: -1 })
      .populate('reviewerId', 'name email')
      .lean();

    return sendSuccess(res, { report, reviews });
  } catch (err) {
    return next(err);
  }
}

export async function updateTeamReport(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const report = await TeamReport.findOne({ _id: req.params.id, companyId });
    if (!report) return next(Errors.notFound('Team report not found'));

    if (!isTeamRole(req.auth, report.teamId, ['team_lead'])) {
      return next(Errors.forbidden('Only an active Team Lead for this team can edit this report'));
    }

    if (report.status === 'approved') {
      return next(
        Errors.conflict(
          'Approved reports are locked and cannot be silently edited. Create a traceable amendment revision instead.'
        )
      );
    }

    if (!['draft', 'revision_requested'].includes(report.status)) {
      return next(
        Errors.conflict(
          `Report cannot be edited while status is "${report.status}".`
        )
      );
    }

    const { title, reportPeriodStart, reportPeriodEnd, content } = req.body;
    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const nextStart =
      reportPeriodStart !== undefined
        ? toDateOnlyUTC(reportPeriodStart, companyTz)
        : toDateOnlyUTC(report.reportPeriodStart);
    const nextEnd =
      reportPeriodEnd !== undefined
        ? toDateOnlyUTC(reportPeriodEnd, companyTz)
        : toDateOnlyUTC(report.reportPeriodEnd);
    if (nextEnd < nextStart) {
      return next(
        Errors.validation('Report period end date must be on or after period start date')
      );
    }
    if (title !== undefined) report.title = title;
    if (reportPeriodStart !== undefined) report.reportPeriodStart = nextStart;
    if (reportPeriodEnd !== undefined) report.reportPeriodEnd = nextEnd;
    if (content) {
      report.content = {
        ...(report.content?.toObject ? report.content.toObject() : report.content),
        ...content,
      };
    }
    report.content.metricsSnapshot = await computeTeamMetricsSnapshot(companyId, report.teamId, companyTz);

    await report.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_report.updated',
      resourceType: 'TeamReport',
      resourceId: report._id,
      metadata: { revisionNumber: report.revisionNumber, status: report.status },
    });

    return sendSuccess(res, { report }, 'Team report updated');
  } catch (err) {
    return next(err);
  }
}

export async function amendApprovedTeamReport(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const report = await TeamReport.findOne({ _id: req.params.id, companyId });
    if (!report) return next(Errors.notFound('Team report not found'));

    if (!isTeamRole(req.auth, report.teamId, ['team_lead'])) {
      return next(Errors.forbidden('Only an active Team Lead for this team can create an amendment'));
    }

    if (report.status !== 'approved') {
      return next(Errors.badRequest('Only approved reports require a new amendment revision'));
    }

    report.revisionNumber += 1;
    report.status = 'draft';
    report.approvedAt = null;
    report.approvedBy = null;
    await report.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_report.amendment_opened',
      resourceType: 'TeamReport',
      resourceId: report._id,
      metadata: { newRevisionNumber: report.revisionNumber },
    });

    return sendSuccess(
      res,
      { report },
      `Opened traceable amendment revision #${report.revisionNumber}`
    );
  } catch (err) {
    return next(err);
  }
}

export async function submitTeamReport(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const report = await TeamReport.findOne({ _id: req.params.id, companyId });
    if (!report) return next(Errors.notFound('Team report not found'));

    if (!isTeamRole(req.auth, report.teamId, ['team_lead'])) {
      return next(Errors.forbidden('Only an active Team Lead for this team can submit this report'));
    }

    if (!['draft', 'revision_requested'].includes(report.status)) {
      return next(
        Errors.conflict(
          `Cannot submit report from status "${report.status}".`
        )
      );
    }

    if (report.status === 'revision_requested') {
      report.revisionNumber += 1;
    }

    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    report.content.metricsSnapshot = await computeTeamMetricsSnapshot(companyId, report.teamId, companyTz);
    report.status = 'pending_review';
    report.submittedAt = new Date();
    await report.save();

    const managers = await TeamMembership.find({
      companyId,
      teamId: report.teamId,
      teamRole: 'manager',
      status: 'active',
    })
      .select('userId')
      .lean();

    await notifyMany(
      managers.map((m) => m.userId),
      {
        companyId,
        type: 'team_report_submitted',
        title: `Team report ready for approval`,
        message: `${req.auth.user.name} submitted "${report.title}" (rev #${report.revisionNumber}) for Manager review.`,
        resourceType: 'TeamReport',
        resourceId: report._id,
      }
    );

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_report.submitted',
      resourceType: 'TeamReport',
      resourceId: report._id,
      metadata: { revisionNumber: report.revisionNumber, teamId: report.teamId },
    });

    return sendSuccess(res, { report }, 'Team report submitted for Manager approval');
  } catch (err) {
    return next(err);
  }
}

/**
 * Manager decision endpoint.
 * Enforces:
 * - Authorized Manager membership on report.teamId
 * - Atomic conditional update on (companyId, _id, status='pending_review', revisionNumber)
 * - First valid decision wins; competing/stale requests return HTTP 409 Conflict
 */
export async function reviewTeamReport(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const { decision, expectedRevision, comments } = req.body;

    const currentReport = await TeamReport.findOne({ _id: req.params.id, companyId }).lean();
    if (!currentReport) return next(Errors.notFound('Team report not found'));

    if (!isTeamRole(req.auth, currentReport.teamId, ['manager'])) {
      return next(
        Errors.forbidden('Only an authorized Manager of this team can approve or request revisions')
      );
    }

    const targetRevision = expectedRevision ?? currentReport.revisionNumber;
    if (expectedRevision !== undefined && expectedRevision !== currentReport.revisionNumber) {
      return next(
        Errors.conflict(
          `Report revision mismatch (expected ${expectedRevision}, current is ${currentReport.revisionNumber}). Please refresh.`
        )
      );
    }

    const now = new Date();
    const updateFields = {
      status: decision,
      lastDecisionBy: req.auth.user._id,
      lastDecisionAt: now,
      lastDecisionComments: comments || '',
    };
    if (decision === 'approved') {
      updateFields.approvedAt = now;
      updateFields.approvedBy = req.auth.user._id;
    }

    // Atomic conditional update: first valid Manager decision wins
    const updatedReport = await TeamReport.findOneAndUpdate(
      {
        _id: currentReport._id,
        companyId,
        status: 'pending_review',
        revisionNumber: targetRevision,
      },
      { $set: updateFields },
      { new: true }
    )
      .populate('teamId', 'name')
      .populate('createdBy', 'name email')
      .populate('approvedBy', 'name email')
      .populate('lastDecisionBy', 'name email');

    if (!updatedReport) {
      const latest = await TeamReport.findById(currentReport._id)
        .populate('lastDecisionBy', 'name email')
        .lean();
      return next(
        Errors.conflict(
          `This report revision has already been decided (current status: "${latest?.status}"). Refresh to view the recorded decision.`,
          { currentStatus: latest?.status, revisionNumber: latest?.revisionNumber }
        )
      );
    }

    const review = await ReportReview.create({
      companyId,
      reportId: updatedReport._id,
      reportRevision: updatedReport.revisionNumber,
      reviewerId: req.auth.user._id,
      decision,
      comments: comments || '',
      reviewedAt: now,
    });

    await createNotification({
      companyId,
      recipientId: updatedReport.createdBy?._id || updatedReport.createdBy,
      type: decision === 'approved' ? 'team_report_approved' : 'team_report_revision_requested',
      title:
        decision === 'approved'
          ? `Team report approved: ${updatedReport.title}`
          : `Report revision requested: ${updatedReport.title}`,
      message:
        decision === 'approved'
          ? `Manager ${req.auth.user.name} approved revision #${updatedReport.revisionNumber}.`
          : `Manager ${req.auth.user.name} requested revisions: ${comments}`,
      resourceType: 'TeamReport',
      resourceId: updatedReport._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_report.reviewed',
      resourceType: 'TeamReport',
      resourceId: updatedReport._id,
      metadata: {
        decision,
        reportRevision: updatedReport.revisionNumber,
        teamId: updatedReport.teamId?._id || updatedReport.teamId,
      },
    });

    return sendSuccess(
      res,
      { report: updatedReport, review },
      decision === 'approved' ? 'Team report approved' : 'Revision requested for team report'
    );
  } catch (err) {
    return next(err);
  }
}

export async function getTeamReportReviews(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const report = await TeamReport.findOne({ _id: req.params.id, companyId }).lean();
    if (!report) return next(Errors.notFound('Team report not found'));

    if (req.auth.role !== 'company_admin') {
      const { teamRoleMap } = getUserTeamContext(req.auth);
      if (!teamRoleMap.has(report.teamId.toString())) {
        return next(Errors.forbidden('Access denied'));
      }
    }

    const reviews = await ReportReview.find({ companyId, reportId: report._id })
      .sort({ reportRevision: -1, reviewedAt: -1 })
      .populate('reviewerId', 'name email')
      .lean();

    return sendSuccess(res, { reviews });
  } catch (err) {
    return next(err);
  }
}
