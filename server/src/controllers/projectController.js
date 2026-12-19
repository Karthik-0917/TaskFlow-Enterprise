import { Project } from '../models/Project.js';
import { ProjectMembership } from '../models/ProjectMembership.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Task } from '../models/Task.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { getCompanyTodayUTC, resolveTimeZone, toDateOnlyUTC } from '../utils/dates.js';
import {
  getAccessibleProjectIds,
  hasAnyTeamRole,
  resolveProjectAccess,
} from '../utils/permissions.js';

export async function createProject(req, res, next) {
  try {
    const canCreate =
      req.auth.role === 'company_admin' ||
      req.auth.role === 'manager' ||
      hasAnyTeamRole(req.auth, ['manager']);

    if (!canCreate) {
      return next(Errors.forbidden('Only Company Admins or Managers can create projects'));
    }

    const companyId = req.auth.companyId;
    const {
      name,
      code,
      category,
      description,
      startDate,
      dueDate,
      status,
      teamIds = [],
      memberUserIds = [],
    } = req.body;

    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const parsedStartDate = startDate ? toDateOnlyUTC(startDate, companyTz) : null;
    const parsedDueDate = dueDate ? toDateOnlyUTC(dueDate, companyTz) : null;
    if (parsedStartDate && parsedDueDate && parsedDueDate < parsedStartDate) {
      return next(Errors.validation('Project due date must be on or after start date'));
    }

    if (teamIds.length > 0) {
      const validTeams = await Team.countDocuments({
        companyId,
        _id: { $in: teamIds },
        status: 'active',
      });
      if (validTeams !== teamIds.length) {
        return next(Errors.badRequest('One or more selected teams do not belong to this company'));
      }
    }

    if (memberUserIds.length > 0) {
      const validUsers = await CompanyMembership.countDocuments({
        companyId,
        userId: { $in: memberUserIds },
        status: 'active',
      });
      if (validUsers !== memberUserIds.length) {
        return next(Errors.badRequest('One or more selected users are not active members of this company'));
      }
    }

    const generatedCode =
      code ||
      name
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase() ||
      'PRJ';

    const project = await Project.create({
      companyId,
      name,
      code: generatedCode,
      category,
      description,
      startDate: parsedStartDate,
      dueDate: parsedDueDate,
      status,
      ownerId: req.auth.user._id,
      createdBy: req.auth.user._id,
    });

    const membershipsToInsert = [
      {
        companyId,
        projectId: project._id,
        targetType: 'user',
        userId: req.auth.user._id,
        projectRole: 'owner',
        status: 'active',
        addedBy: req.auth.user._id,
      },
    ];

    for (const tid of new Set(teamIds)) {
      membershipsToInsert.push({
        companyId,
        projectId: project._id,
        targetType: 'team',
        teamId: tid,
        projectRole: 'contributor',
        status: 'active',
        addedBy: req.auth.user._id,
      });
    }

    for (const uid of new Set(memberUserIds)) {
      if (uid.toString() === req.auth.user._id.toString()) continue;
      membershipsToInsert.push({
        companyId,
        projectId: project._id,
        targetType: 'user',
        userId: uid,
        projectRole: 'contributor',
        status: 'active',
        addedBy: req.auth.user._id,
      });
    }

    await ProjectMembership.insertMany(membershipsToInsert);

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'project.created',
      resourceType: 'Project',
      resourceId: project._id,
      metadata: { name: project.name, code: project.code, teamCount: teamIds.length },
    });

    return sendSuccess(res, { project }, 'Project created successfully', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listProjects(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const companyId = req.auth.companyId;
    const accessibleIds = await getAccessibleProjectIds(req.auth);

    const filter = {
      companyId,
      _id: { $in: accessibleIds },
    };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.category && req.query.category !== 'All') filter.category = req.query.category;
    if (req.query.search) {
      const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { code: rx }, { category: rx }];
    }

    let sortObj = { dueDate: 1, createdAt: -1 };
    if (req.query.sortBy === 'newest') sortObj = { createdAt: -1 };
    if (req.query.sortBy === 'name') sortObj = { name: 1 };

    const [projects, total, allMatchingProjects] = await Promise.all([
      Project.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .populate('ownerId', 'name email')
        .lean(),
      Project.countDocuments(filter),
      Project.find(filter).select('_id status').lean(),
    ]);

    const projectIds = projects.map((p) => p._id);
    const allMatchingIds = allMatchingProjects.map((p) => p._id);
    const companyToday = getCompanyTodayUTC(req.auth.company?.settings?.timezone);

    const [taskAgg, allTaskAgg, projectMemberships] = await Promise.all([
      Task.aggregate([
        { $match: { companyId, projectId: { $in: projectIds } } },
        {
          $group: {
            _id: '$projectId',
            total: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
            inProgress: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['in_progress', 'under_review', 'revision_required']] },
                  1,
                  0,
                ],
              },
            },
            overdue: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$status', 'completed'] },
                      { $lt: ['$dueDate', companyToday] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      allMatchingIds.length > 0
        ? Task.aggregate([
            { $match: { companyId, projectId: { $in: allMatchingIds } } },
            {
              $group: {
                _id: '$projectId',
                total: { $sum: 1 },
                completed: {
                  $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
                },
              },
            },
          ])
        : Promise.resolve([]),
      ProjectMembership.find({
        companyId,
        projectId: { $in: projectIds },
        status: 'active',
      })
        .populate('userId', 'name')
        .populate('teamId', 'name')
        .lean(),
    ]);

    const allTaskMap = new Map(allTaskAgg.map((t) => [t._id.toString(), t]));
    const totalProgressSum = allMatchingProjects.reduce((acc, p) => {
      const s = allTaskMap.get(p._id.toString());
      const pct = s && s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0;
      return acc + pct;
    }, 0);
    const portfolioSummary = {
      activeCount: allMatchingProjects.filter((p) => p.status === 'active').length,
      completedCount: allMatchingProjects.filter((p) => p.status === 'completed').length,
      onHoldCount: allMatchingProjects.filter((p) => p.status === 'on_hold').length,
      avgProgress:
        allMatchingProjects.length > 0
          ? Math.round(totalProgressSum / allMatchingProjects.length)
          : 0,
    };

    const taskMap = new Map(taskAgg.map((t) => [t._id.toString(), t]));
    const memberMap = new Map();

    for (const pm of projectMemberships) {
      const pid = pm.projectId.toString();
      if (!memberMap.has(pid)) memberMap.set(pid, { users: [], teams: [] });
      if (pm.targetType === 'user' && pm.userId) {
        memberMap.get(pid).users.push({ id: pm.userId._id, name: pm.userId.name, role: pm.projectRole });
      }
      if (pm.targetType === 'team' && pm.teamId) {
        memberMap.get(pid).teams.push({ id: pm.teamId._id, name: pm.teamId.name });
      }
    }

    const enriched = projects.map((p) => {
      const stats = taskMap.get(p._id.toString()) || {
        total: 0,
        completed: 0,
        inProgress: 0,
        overdue: 0,
      };
      const parts = memberMap.get(p._id.toString()) || { users: [], teams: [] };
      const progressPercent = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
      return {
        ...p,
        taskStats: { ...stats, progressPercent },
        participants: parts,
      };
    });

    return sendSuccess(res, { projects: enriched }, 'Projects retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      summary: portfolioSummary,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getProjectById(req, res, next) {
  try {
    const access = await resolveProjectAccess(req.auth, req.params.id);
    if (!access) {
      return next(Errors.forbidden('Project not found or access denied'));
    }

    const companyId = req.auth.companyId;
    const projectId = access.project._id;

    const [projectPopulated, memberships, tasks] = await Promise.all([
      Project.findById(projectId).populate('ownerId', 'name email').lean(),
      ProjectMembership.find({ companyId, projectId, status: 'active' })
        .populate('userId', 'name email')
        .populate('teamId', 'name description')
        .lean(),
      Task.find({ companyId, projectId })
        .sort({ dueDate: 1 })
        .populate('assignedTo', 'name email')
        .populate('teamId', 'name')
        .lean(),
    ]);

    // Also resolve team members for teams linked to this project so UI can display eligible assignees
    const linkedTeamIds = memberships
      .filter((m) => m.targetType === 'team' && m.teamId)
      .map((m) => m.teamId._id);

    const teamMemberLinks =
      linkedTeamIds.length > 0
        ? await TeamMembership.find({
            companyId,
            teamId: { $in: linkedTeamIds },
            status: 'active',
          })
            .populate('userId', 'name email')
            .lean()
        : [];

    const eligibleMap = new Map();
    for (const pm of memberships) {
      if (pm.targetType === 'user' && pm.userId) {
        eligibleMap.set(pm.userId._id.toString(), {
          userId: pm.userId._id,
          name: pm.userId.name,
          email: pm.userId.email,
          source: pm.projectRole,
        });
      }
    }
    for (const tm of teamMemberLinks) {
      if (tm.userId) {
        const key = tm.userId._id.toString();
        if (!eligibleMap.has(key)) {
          eligibleMap.set(key, {
            userId: tm.userId._id,
            name: tm.userId.name,
            email: tm.userId.email,
            source: tm.teamRole,
          });
        }
      }
    }

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'completed').length;
    const companyToday = getCompanyTodayUTC(req.auth.company?.settings?.timezone);
    const overdueTasks = tasks.filter(
      (t) => t.status !== 'completed' && t.dueDate && toDateOnlyUTC(t.dueDate) < companyToday
    ).length;

    return sendSuccess(res, {
      project: projectPopulated,
      permissions: {
        canManageProject: access.canManageProject,
        canManageTasks: access.canManageTasks,
      },
      memberships,
      eligibleMembers: Array.from(eligibleMap.values()),
      tasks,
      metrics: {
        totalTasks,
        completedTasks,
        overdueTasks,
        progressPercent: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const access = await resolveProjectAccess(req.auth, req.params.id);
    if (!access) {
      return next(Errors.forbidden('Project not found or access denied'));
    }
    if (!access.canManageProject) {
      return next(Errors.forbidden('You do not have permission to edit this project'));
    }

    const project = access.project;
    const { name, category, description, startDate, dueDate, status } = req.body;
    const companyTz = resolveTimeZone(req.auth.company?.settings?.timezone);
    const nextStart =
      startDate !== undefined
        ? startDate
          ? toDateOnlyUTC(startDate, companyTz)
          : null
        : project.startDate
          ? toDateOnlyUTC(project.startDate)
          : null;
    const nextDue =
      dueDate !== undefined
        ? dueDate
          ? toDateOnlyUTC(dueDate, companyTz)
          : null
        : project.dueDate
          ? toDateOnlyUTC(project.dueDate)
          : null;
    if (nextStart && nextDue && nextDue < nextStart) {
      return next(Errors.validation('Project due date must be on or after start date'));
    }
    if (name !== undefined) project.name = name;
    if (category !== undefined) project.category = category;
    if (description !== undefined) project.description = description;
    if (startDate !== undefined) project.startDate = nextStart;
    if (dueDate !== undefined) project.dueDate = nextDue;
    if (status !== undefined) project.status = status;

    await project.save();

    await recordAudit({
      companyId: req.auth.companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'project.updated',
      resourceType: 'Project',
      resourceId: project._id,
      metadata: { updatedFields: Object.keys(req.body), status: project.status },
    });

    return sendSuccess(res, { project }, 'Project updated');
  } catch (err) {
    return next(err);
  }
}

export async function addProjectMember(req, res, next) {
  try {
    const access = await resolveProjectAccess(req.auth, req.params.id);
    if (!access) return next(Errors.forbidden('Project not found or access denied'));
    if (!access.canManageProject) {
      return next(Errors.forbidden('Only project managers or admins can manage project access'));
    }

    const companyId = req.auth.companyId;
    const projectId = access.project._id;
    const { targetType, userId, teamId, projectRole } = req.body;

    if (targetType === 'user') {
      const member = await CompanyMembership.findOne({
        companyId,
        userId,
        status: 'active',
      }).lean();
      if (!member) {
        return next(Errors.badRequest('User must be an active member of this company'));
      }

      let existing = await ProjectMembership.findOne({
        companyId,
        projectId,
        targetType: 'user',
        userId,
      });
      if (existing) {
        if (existing.status === 'active') {
          return next(Errors.conflict('User is already a member of this project'));
        }
        existing.status = 'active';
        existing.projectRole = projectRole;
        await existing.save();
      } else {
        existing = await ProjectMembership.create({
          companyId,
          projectId,
          targetType: 'user',
          userId,
          projectRole,
          status: 'active',
          addedBy: req.auth.user._id,
        });
      }

      await recordAudit({
        companyId,
        actor: req.auth.user,
        actorRole: req.auth.role,
        action: 'project_membership.added',
        resourceType: 'ProjectMembership',
        resourceId: existing._id,
        metadata: { projectId, targetType, userId, projectRole },
      });

      return sendSuccess(res, { membership: existing }, 'User added to project', 201);
    }

    const team = await Team.findOne({ _id: teamId, companyId, status: 'active' }).lean();
    if (!team) {
      return next(Errors.badRequest('Team must be an active team of this company'));
    }

    let existingTeam = await ProjectMembership.findOne({
      companyId,
      projectId,
      targetType: 'team',
      teamId,
    });
    if (existingTeam) {
      if (existingTeam.status === 'active') {
        return next(Errors.conflict('Team is already assigned to this project'));
      }
      existingTeam.status = 'active';
      await existingTeam.save();
    } else {
      existingTeam = await ProjectMembership.create({
        companyId,
        projectId,
        targetType: 'team',
        teamId,
        projectRole: 'contributor',
        status: 'active',
        addedBy: req.auth.user._id,
      });
    }

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'project_membership.added',
      resourceType: 'ProjectMembership',
      resourceId: existingTeam._id,
      metadata: { projectId, targetType, teamId },
    });

    return sendSuccess(res, { membership: existingTeam }, 'Team added to project', 201);
  } catch (err) {
    return next(err);
  }
}

export async function removeProjectMember(req, res, next) {
  try {
    const access = await resolveProjectAccess(req.auth, req.params.id);
    if (!access) return next(Errors.forbidden('Project not found or access denied'));
    if (!access.canManageProject) {
      return next(Errors.forbidden('Only project managers or admins can remove project access'));
    }

    const membership = await ProjectMembership.findOneAndUpdate(
      { _id: req.params.membershipId, companyId: req.auth.companyId, projectId: access.project._id },
      { $set: { status: 'inactive' } },
      { new: true }
    );
    if (!membership) return next(Errors.notFound('Project membership not found'));

    await recordAudit({
      companyId: req.auth.companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'project_membership.removed',
      resourceType: 'ProjectMembership',
      resourceId: membership._id,
      metadata: { projectId: access.project._id },
    });

    return sendSuccess(res, { membership }, 'Project membership removed');
  } catch (err) {
    return next(err);
  }
}
