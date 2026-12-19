import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { ProjectMembership } from '../models/ProjectMembership.js';
import { Team } from '../models/Team.js';
import { Submission } from '../models/Submission.js';
import { Review } from '../models/Review.js';
import { AuditLog } from '../models/AuditLog.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { createNotification } from '../utils/notify.js';
import { getCompanyTodayUTC, resolveTimeZone, toDateOnlyUTC } from '../utils/dates.js';
import {
  canViewSubmission,
  getAccessibleProjectIds,
  isEligibleProjectAssignee,
  resolveProjectAccess,
} from '../utils/permissions.js';

const EMPLOYEE_ALLOWED_STATUSES = ['todo', 'in_progress', 'blocked'];

async function validateProjectTeam(companyId, projectId, teamId) {
  const team = await Team.findOne({ _id: teamId, companyId, status: 'active' }).lean();
  if (!team) {
    return Errors.badRequest('Selected team does not exist in this company');
  }
  const linked = await ProjectMembership.findOne({
    companyId,
    projectId,
    targetType: 'team',
    teamId,
    status: 'active',
  }).lean();
  if (!linked) {
    return Errors.badRequest('Selected team is not assigned to this project');
  }
  return null;
}

async function createTaskWithAtomicCode(companyId, project, taskPayload) {
  const prefix = project.code || 'TSK';
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const updatedProj = await Project.findOneAndUpdate(
      { _id: project._id, companyId },
      { $inc: { taskSeq: 1 } },
      { new: true }
    ).lean();
    const seq = updatedProj?.taskSeq || 1;
    const taskCode = `${prefix}-${seq}`;
    try {
      const task = await Task.create({ ...taskPayload, taskCode });
      return task;
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.taskCode) {
        // Legacy or sparse project: find maximum numeric suffix and atomically $max taskSeq
        const existingCodes = await Task.find({ companyId, projectId: project._id })
          .select('taskCode')
          .lean();
        const maxExistingSeq = existingCodes.reduce((maxVal, item) => {
          const match = /-(\d+)$/.exec(item.taskCode || '');
          return match ? Math.max(maxVal, Number(match[1])) : maxVal;
        }, 0);
        if (maxExistingSeq > 0) {
          await Project.updateOne(
            { _id: project._id, companyId },
            { $max: { taskSeq: maxExistingSeq } }
          );
        }
        continue;
      }
      throw err;
    }
  }
  throw Errors.conflict('Unable to allocate unique task code under concurrency. Please retry.');
}

export async function createTask(req, res, next) {
  try {
    const { projectId, teamId, title, description, assignedTo, priority, dueDate } = req.body;
    const companyId = req.auth.companyId;

    const access = await resolveProjectAccess(req.auth, projectId);
    if (!access) {
      return next(Errors.forbidden('Project not found or access denied'));
    }
    if (!access.canManageTasks) {
      return next(Errors.forbidden('You do not have permission to create tasks in this project'));
    }

    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const parsedDueDate = toDateOnlyUTC(dueDate, companyTz);
    const companyToday = getCompanyTodayUTC(companyTz);
    if (parsedDueDate < companyToday) {
      return next(
        Errors.validation('Task due date cannot be in the past', [
          { field: 'dueDate', message: 'Task due date cannot be in the past' },
        ])
      );
    }
    if (
      access.project.startDate &&
      parsedDueDate < toDateOnlyUTC(access.project.startDate)
    ) {
      return next(
        Errors.validation('Task due date cannot be earlier than the project start date')
      );
    }

    if (teamId) {
      const teamErr = await validateProjectTeam(companyId, projectId, teamId);
      if (teamErr) return next(teamErr);
    }

    const eligible = await isEligibleProjectAssignee(companyId, access.project, assignedTo);
    if (!eligible) {
      return next(
        Errors.badRequest(
          'Assignee must be an active company member with access to this project'
        )
      );
    }

    const task = await createTaskWithAtomicCode(companyId, access.project, {
      companyId,
      projectId,
      teamId: teamId || null,
      title,
      description,
      assignedTo,
      assignedBy: req.auth.user._id,
      priority,
      status: 'todo',
      progressPercent: 0,
      dueDate: parsedDueDate,
    });
    const taskCode = task.taskCode;

    await createNotification({
      companyId,
      recipientId: assignedTo,
      type: 'task_assigned',
      title: `New task assigned: ${task.taskCode}`,
      message: `You were assigned "${task.title}" in project ${access.project.name}.`,
      resourceType: 'Task',
      resourceId: task._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'task.created',
      resourceType: 'Task',
      resourceId: task._id,
      metadata: { taskCode, projectId, assignedTo, priority },
    });

    const populated = await Task.findById(task._id)
      .populate('projectId', 'name code')
      .populate('assignedTo', 'name email')
      .populate('assignedBy', 'name email')
      .populate('teamId', 'name')
      .lean();

    return sendSuccess(res, { task: populated }, 'Task created and assigned', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listTasks(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 30, maxLimit: 100 });
    const companyId = req.auth.companyId;
    const accessibleProjectIds = await getAccessibleProjectIds(req.auth);

    const filter = {
      companyId,
      projectId: { $in: accessibleProjectIds },
    };

    if (req.query.projectId) {
      const requestedAllowed = accessibleProjectIds.some(
        (id) => id.toString() === req.query.projectId.toString()
      );
      if (!requestedAllowed) {
        return next(Errors.forbidden('You do not have access to this project'));
      }
      filter.projectId = req.query.projectId;
    }

    if (req.query.scope === 'mine') {
      filter.assignedTo = req.auth.user._id;
    } else if (req.query.assignedTo) {
      filter.assignedTo = req.query.assignedTo;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;
    if (req.query.teamId) filter.teamId = req.query.teamId;

    if (req.query.overdue === 'true') {
      filter.status = { $ne: 'completed' };
      filter.dueDate = { $lt: getCompanyTodayUTC(req.auth.company?.settings?.timezone) };
    }

    if (req.query.search) {
      const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { taskCode: rx }, { description: rx }];
    }

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .sort({ dueDate: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('projectId', 'name code category')
        .populate('assignedTo', 'name email')
        .populate('assignedBy', 'name email')
        .populate('teamId', 'name')
        .lean(),
      Task.countDocuments(filter),
    ]);

    return sendSuccess(res, { tasks }, 'Tasks retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTaskById(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const task = await Task.findOne({ _id: req.params.id, companyId })
      .populate('projectId', 'name code status ownerId')
      .populate('assignedTo', 'name email')
      .populate('assignedBy', 'name email')
      .populate('teamId', 'name')
      .populate('progressNotes.authorId', 'name email')
      .lean();

    if (!task) {
      return next(Errors.notFound('Task not found'));
    }

    const access = await resolveProjectAccess(req.auth, task.projectId._id);
    if (!access) {
      return next(Errors.forbidden('You do not have access to this task'));
    }

    const [allSubmissions, history] = await Promise.all([
      Submission.find({ companyId, taskId: task._id })
        .sort({ revisionNumber: -1 })
        .populate('employeeId', 'name email')
        .lean(),
      AuditLog.find({ companyId, resourceType: 'Task', resourceId: task._id })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
    ]);

    const visibilityChecks = await Promise.all(
      allSubmissions.map((sub) => canViewSubmission(req.auth, sub))
    );
    const submissions = allSubmissions.filter((_, idx) => visibilityChecks[idx]);
    const visibleSubIds = submissions.map((s) => s._id);

    const reviews =
      visibleSubIds.length > 0
        ? await Review.find({ companyId, submissionId: { $in: visibleSubIds } })
            .sort({ reviewedAt: -1 })
            .populate('reviewerId', 'name email')
            .lean()
        : [];

    return sendSuccess(res, {
      task,
      permissions: {
        canManageTasks: access.canManageTasks,
        isAssignee: task.assignedTo._id.toString() === req.auth.user._id.toString(),
      },
      submissions,
      reviews,
      history,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const task = await Task.findOne({ _id: req.params.id, companyId });
    if (!task) return next(Errors.notFound('Task not found'));

    const access = await resolveProjectAccess(req.auth, task.projectId);
    if (!access) return next(Errors.forbidden('Access denied'));

    const isAssignee = task.assignedTo.toString() === req.auth.user._id.toString();
    if (!access.canManageTasks && !isAssignee) {
      return next(Errors.forbidden('You are not authorized to update this task'));
    }

    const { title, description, priority, status, progressPercent, blockerReason, dueDate, teamId } =
      req.body;

    // Employees cannot self-approve or mark tasks completed directly; they submit work for review
    if (!access.canManageTasks) {
      const managerOnlyAttempt =
        title !== undefined ||
        description !== undefined ||
        priority !== undefined ||
        dueDate !== undefined ||
        teamId !== undefined;
      if (managerOnlyAttempt) {
        return next(
          Errors.forbidden('Only Team Leads, Managers, or Admins can edit task scope or deadlines')
        );
      }
      if (status !== undefined && !EMPLOYEE_ALLOWED_STATUSES.includes(status)) {
        return next(
          Errors.badRequest(
            'Employees can set status to todo, in_progress, or blocked. Submit work for Team Lead review to complete.'
          )
        );
      }
    }

    if (status === 'completed' && !access.canManageTasks) {
      return next(Errors.forbidden('Tasks require Team Lead submission approval to complete'));
    }

    if (teamId !== undefined && teamId !== null) {
      const teamErr = await validateProjectTeam(companyId, task.projectId, teamId);
      if (teamErr) return next(teamErr);
    }

    const previousStatus = task.status;

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) {
      const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
      const parsedDue = toDateOnlyUTC(dueDate, companyTz);
      if (
        access.project.startDate &&
        parsedDue < toDateOnlyUTC(access.project.startDate)
      ) {
        return next(
          Errors.validation('Task due date cannot be earlier than the project start date')
        );
      }
      task.dueDate = parsedDue;
    }
    if (teamId !== undefined) task.teamId = teamId || null;
    if (progressPercent !== undefined) task.progressPercent = progressPercent;
    if (blockerReason !== undefined) task.blockerReason = blockerReason;
    if (status !== undefined) {
      if (status === 'blocked' && !(blockerReason || task.blockerReason)) {
        return next(Errors.validation('Please provide a blocker reason when marking a task as blocked'));
      }
      task.status = status;
      if (status === 'completed') {
        task.completedAt = new Date();
        task.progressPercent = 100;
      } else if (status !== 'under_review') {
        task.completedAt = null;
      }
    }

    await task.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'task.updated',
      resourceType: 'Task',
      resourceId: task._id,
      metadata: {
        taskCode: task.taskCode,
        previousStatus,
        newStatus: task.status,
        progressPercent: task.progressPercent,
      },
    });

    const populated = await Task.findById(task._id)
      .populate('projectId', 'name code')
      .populate('assignedTo', 'name email')
      .populate('teamId', 'name')
      .lean();

    return sendSuccess(res, { task: populated }, 'Task updated');
  } catch (err) {
    return next(err);
  }
}

export async function assignTask(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const task = await Task.findOne({ _id: req.params.id, companyId });
    if (!task) return next(Errors.notFound('Task not found'));

    const access = await resolveProjectAccess(req.auth, task.projectId);
    if (!access || !access.canManageTasks) {
      return next(Errors.forbidden('You do not have permission to reassign this task'));
    }

    const { assignedTo, teamId } = req.body;
    if (teamId !== undefined && teamId !== null) {
      const teamErr = await validateProjectTeam(companyId, task.projectId, teamId);
      if (teamErr) return next(teamErr);
    }

    const eligible = await isEligibleProjectAssignee(companyId, access.project, assignedTo);
    if (!eligible) {
      return next(
        Errors.badRequest('Assignee must be an active company member with access to this project')
      );
    }

    const previousAssignee = task.assignedTo;
    task.assignedTo = assignedTo;
    if (teamId !== undefined) task.teamId = teamId || null;
    await task.save();

    await createNotification({
      companyId,
      recipientId: assignedTo,
      type: 'task_assigned',
      title: `Task assigned: ${task.taskCode}`,
      message: `You were assigned "${task.title}".`,
      resourceType: 'Task',
      resourceId: task._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'task.reassigned',
      resourceType: 'Task',
      resourceId: task._id,
      metadata: { previousAssignee, newAssignee: assignedTo },
    });

    return sendSuccess(res, { task }, 'Task reassigned');
  } catch (err) {
    return next(err);
  }
}

export async function addTaskNote(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const task = await Task.findOne({ _id: req.params.id, companyId });
    if (!task) return next(Errors.notFound('Task not found'));

    const access = await resolveProjectAccess(req.auth, task.projectId);
    if (!access) return next(Errors.forbidden('Access denied'));

    task.progressNotes.push({
      authorId: req.auth.user._id,
      body: req.body.body,
      createdAt: new Date(),
    });
    await task.save();

    const populated = await Task.findById(task._id)
      .populate('progressNotes.authorId', 'name email')
      .lean();

    return sendSuccess(res, { progressNotes: populated.progressNotes }, 'Progress note added', 201);
  } catch (err) {
    return next(err);
  }
}
