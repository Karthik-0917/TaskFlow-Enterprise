import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Submission } from '../models/Submission.js';
import { TeamReport } from '../models/TeamReport.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Team } from '../models/Team.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { getAccessibleProjectIds, getUserTeamContext } from '../utils/permissions.js';
import { getCompanyTodayUTC, resolveTimeZone, toDateOnlyUTC, toTimeZoneDateKey } from '../utils/dates.js';

export async function listNotifications(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {
      companyId: req.auth.companyId,
      recipientId: req.auth.user._id,
    };
    if (req.query.unreadOnly === 'true') {
      filter.readAt = null;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({
        companyId: req.auth.companyId,
        recipientId: req.auth.user._id,
        readAt: null,
      }),
    ]);

    return sendSuccess(res, { notifications, unreadCount }, 'Notifications retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        companyId: req.auth.companyId,
        recipientId: req.auth.user._id,
      },
      { $set: { readAt: new Date() } },
      { new: true }
    );
    if (!notification) return next(Errors.notFound('Notification not found'));
    return sendSuccess(res, { notification }, 'Notification marked as read');
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      {
        companyId: req.auth.companyId,
        recipientId: req.auth.user._id,
        readAt: null,
      },
      { $set: { readAt: new Date() } }
    );
    return sendSuccess(res, {}, 'All notifications marked as read');
  } catch (err) {
    return next(err);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    if (!['company_admin', 'manager'].includes(req.auth.role)) {
      return next(Errors.forbidden('Only Company Admins and Managers can view company audit logs'));
    }

    const filter = { companyId: req.auth.companyId };
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;
    if (req.query.action) filter.action = req.query.action;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);

    return sendSuccess(res, { logs }, 'Audit logs retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Computes transparent operational dashboard & analytics metrics
 * exclusively from stored MongoDB records inside the authenticated user's scope.
 */
export async function getDashboardAnalytics(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const accessibleProjectIds = await getAccessibleProjectIds(req.auth);
    const { teamIds, teamRoleMap } = getUserTeamContext(req.auth);
    const now = new Date();
    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const companyToday = getCompanyTodayUTC(companyTz, now);
    const canViewCompanyAudit = ['company_admin', 'manager'].includes(req.auth.role);

    const taskScopeFilter = {
      companyId,
      projectId: { $in: accessibleProjectIds },
    };

    const isEmployeeOnly =
      req.auth.role === 'employee' &&
      !teamIds.some((id) => ['manager', 'team_lead'].includes(teamRoleMap.get(id.toString())));

    if (isEmployeeOnly) {
      taskScopeFilter.assignedTo = req.auth.user._id;
    }

    const [
      allTasks,
      accessibleProjects,
      pendingSubmissions,
      pendingReports,
      activeMembersCount,
      activeTeamsCount,
      recentAudits,
    ] = await Promise.all([
      Task.find(taskScopeFilter)
        .sort({ dueDate: 1 })
        .populate('projectId', 'name code')
        .populate('assignedTo', 'name')
        .lean(),
      Project.find({ companyId, _id: { $in: accessibleProjectIds } })
        .sort({ dueDate: 1 })
        .lean(),
      Submission.countDocuments({
        companyId,
        projectId: { $in: accessibleProjectIds },
        status: 'submitted',
        ...(isEmployeeOnly ? { employeeId: req.auth.user._id } : {}),
      }),
      TeamReport.countDocuments({
        companyId,
        status: 'pending_review',
        ...(req.auth.role === 'company_admin' ? {} : { teamId: { $in: teamIds } }),
      }),
      CompanyMembership.countDocuments({ companyId, status: 'active' }),
      Team.countDocuments({
        companyId,
        status: 'active',
        ...(req.auth.role === 'company_admin' ? {} : { _id: { $in: teamIds } }),
      }),
      canViewCompanyAudit
        ? AuditLog.find({ companyId }).sort({ createdAt: -1 }).limit(10).lean()
        : Promise.resolve([]),
    ]);

    const statusCounts = {
      todo: 0,
      in_progress: 0,
      under_review: 0,
      revision_required: 0,
      completed: 0,
      blocked: 0,
    };
    const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
    let overdueCount = 0;

    for (const t of allTasks) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
      if (priorityCounts[t.priority] !== undefined) priorityCounts[t.priority] += 1;
      if (t.status !== 'completed' && t.dueDate && toDateOnlyUTC(t.dueDate) < companyToday) {
        overdueCount += 1;
      }
    }

    const totalTasks = allTasks.length;
    const completedTasks = statusCounts.completed;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    // Project progress bars derived from tasks inside each accessible project
    const tasksByProject = new Map();
    for (const t of allTasks) {
      const pid = t.projectId?._id?.toString() || t.projectId?.toString();
      if (!pid) continue;
      if (!tasksByProject.has(pid)) tasksByProject.set(pid, { total: 0, completed: 0 });
      const entry = tasksByProject.get(pid);
      entry.total += 1;
      if (t.status === 'completed') entry.completed += 1;
    }

    const projectProgress = accessibleProjects.slice(0, 6).map((p) => {
      const stats = tasksByProject.get(p._id.toString()) || { total: 0, completed: 0 };
      const percent = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
      return {
        id: p._id,
        name: p.name,
        code: p.code,
        status: p.status,
        dueDate: p.dueDate,
        totalTasks: stats.total,
        completedTasks: stats.completed,
        progressPercent: percent,
      };
    });

    // 7-day operational throughput in the authoritative company timezone (DST-safe)
    const completedByDayKey = new Map();
    const updatedByDayKey = new Map();
    for (const t of allTasks) {
      if (t.completedAt) {
        const key = toTimeZoneDateKey(t.completedAt, companyTz);
        completedByDayKey.set(key, (completedByDayKey.get(key) || 0) + 1);
      }
      if (t.updatedAt) {
        const key = toTimeZoneDateKey(t.updatedAt, companyTz);
        updatedByDayKey.set(key, (updatedByDayKey.get(key) || 0) + 1);
      }
    }

    const dailyThroughput = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dayUTC = new Date(companyToday.getTime() - i * 86400000);
      const dayKey = dayUTC.toISOString().slice(0, 10);
      dailyThroughput.push({
        label: dayUTC.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }),
        completed: completedByDayKey.get(dayKey) || 0,
        activity: updatedByDayKey.get(dayKey) || 0,
      });
    }

    const myTasks = allTasks
      .filter((t) => t.assignedTo?._id?.toString() === req.auth.user._id.toString())
      .slice(0, 8);

    const teamFocusTasks = allTasks.filter((t) => t.status !== 'completed').slice(0, 8);

    return sendSuccess(res, {
      summary: {
        totalTasks,
        completedTasks,
        inProgressTasks:
          statusCounts.in_progress + statusCounts.under_review + statusCounts.revision_required,
        overdueTasks: overdueCount,
        blockedTasks: statusCounts.blocked,
        completionRate,
        activeProjects: accessibleProjects.filter((p) => p.status === 'active').length,
        totalProjects: accessibleProjects.length,
        pendingSubmissions,
        pendingReports,
        activeMembersCount,
        activeTeamsCount,
      },
      statusBreakdown: statusCounts,
      priorityBreakdown: priorityCounts,
      projectProgress,
      dailyThroughput,
      myTasks,
      upcomingTasks: teamFocusTasks,
      recentActivities: recentAudits,
      metricDefinitions: [
        {
          key: 'completionRate',
          label: 'Completion Rate',
          formula: 'Completed tasks / Total accessible tasks × 100',
        },
        {
          key: 'overdueTasks',
          label: 'Overdue Tasks',
          formula: 'Tasks where status ≠ completed and dueDate is before today in the company timezone',
        },
        {
          key: 'pendingSubmissions',
          label: 'Pending Submission Reviews',
          formula: 'Employee submissions currently in "submitted" status awaiting Team Lead decision',
        },
        {
          key: 'pendingReports',
          label: 'Reports Awaiting Approval',
          formula: 'Team reports in "pending_review" status awaiting one authorized Manager decision',
        },
      ],
    });
  } catch (err) {
    return next(err);
  }
}
