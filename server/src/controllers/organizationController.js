import { Department } from '../models/Department.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { getUserTeamContext } from '../utils/permissions.js';

// ========================
// DEPARTMENTS
// ========================

export async function createDepartment(req, res, next) {
  try {
    const { name, description } = req.body;
    const companyId = req.auth.companyId;

    const existing = await Department.findOne({ companyId, name }).lean();
    if (existing) {
      return next(Errors.conflict(`Department "${name}" already exists`));
    }

    const department = await Department.create({
      companyId,
      name,
      description,
      createdBy: req.auth.user._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'department.created',
      resourceType: 'Department',
      resourceId: department._id,
      metadata: { name },
    });

    return sendSuccess(res, { department }, 'Department created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listDepartments(req, res, next) {
  try {
    const filter = { companyId: req.auth.companyId };
    if (req.query.status) filter.status = req.query.status;

    const departments = await Department.find(filter).sort({ name: 1 }).lean();
    const teams = await Team.find({ companyId: req.auth.companyId, status: 'active' })
      .select('departmentId')
      .lean();

    const teamCounts = new Map();
    for (const t of teams) {
      if (t.departmentId) {
        const key = t.departmentId.toString();
        teamCounts.set(key, (teamCounts.get(key) || 0) + 1);
      }
    }

    const enriched = departments.map((d) => ({
      ...d,
      teamCount: teamCounts.get(d._id.toString()) || 0,
    }));

    return sendSuccess(res, { departments: enriched });
  } catch (err) {
    return next(err);
  }
}

export async function updateDepartment(req, res, next) {
  try {
    const department = await Department.findOne({
      _id: req.params.id,
      companyId: req.auth.companyId,
    });
    if (!department) return next(Errors.notFound('Department not found'));

    const { name, description, status } = req.body;
    if (name !== undefined) department.name = name;
    if (description !== undefined) department.description = description;
    if (status !== undefined) department.status = status;
    await department.save();

    await recordAudit({
      companyId: req.auth.companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'department.updated',
      resourceType: 'Department',
      resourceId: department._id,
      metadata: { name: department.name, status: department.status },
    });

    return sendSuccess(res, { department }, 'Department updated');
  } catch (err) {
    return next(err);
  }
}

// ========================
// TEAMS & FLEXIBLE MEMBERSHIPS
// ========================

export async function createTeam(req, res, next) {
  try {
    const { name, description, departmentId } = req.body;
    const companyId = req.auth.companyId;

    if (departmentId) {
      const dept = await Department.findOne({ _id: departmentId, companyId }).lean();
      if (!dept) return next(Errors.badRequest('Department not found in this company'));
    }

    const existing = await Team.findOne({ companyId, name }).lean();
    if (existing) {
      return next(Errors.conflict(`Team "${name}" already exists`));
    }

    const team = await Team.create({
      companyId,
      departmentId: departmentId || null,
      name,
      description,
      createdBy: req.auth.user._id,
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team.created',
      resourceType: 'Team',
      resourceId: team._id,
      metadata: { name, departmentId },
    });

    return sendSuccess(res, { team }, 'Team created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function listTeams(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const filter = { companyId };
    if (req.query.status) filter.status = req.query.status;

    if (req.auth.role !== 'company_admin') {
      const { teamIds } = getUserTeamContext(req.auth);
      filter._id = { $in: teamIds };
    }

    const teams = await Team.find(filter)
      .sort({ name: 1 })
      .populate('departmentId', 'name')
      .lean();

    const teamIds = teams.map((t) => t._id);
    const memberships = await TeamMembership.find({
      companyId,
      teamId: { $in: teamIds },
      status: 'active',
    })
      .populate('userId', 'name email')
      .lean();

    const compMemberships = await CompanyMembership.find({
      companyId,
      userId: { $in: memberships.map((m) => m.userId?._id).filter(Boolean) },
    })
      .select('userId employeeId jobTitle')
      .lean();

    const empMap = new Map(compMemberships.map((c) => [c.userId.toString(), c]));
    const membersByTeam = new Map();

    for (const tm of memberships) {
      const tid = tm.teamId.toString();
      if (!membersByTeam.has(tid)) membersByTeam.set(tid, []);
      if (tm.userId) {
        const compInfo = empMap.get(tm.userId._id.toString());
        membersByTeam.get(tid).push({
          id: tm._id,
          userId: tm.userId._id,
          name: tm.userId.name,
          email: tm.userId.email,
          employeeId: compInfo?.employeeId || '',
          jobTitle: compInfo?.jobTitle || '',
          teamRole: tm.teamRole,
          joinedAt: tm.joinedAt,
        });
      }
    }

    const { teamRoleMap } = getUserTeamContext(req.auth);

    const enriched = teams.map((t) => {
      const members = membersByTeam.get(t._id.toString()) || [];
      return {
        ...t,
        department: t.departmentId ? { id: t.departmentId._id, name: t.departmentId.name } : null,
        myTeamRole: teamRoleMap.get(t._id.toString()) || null,
        members,
        counts: {
          managers: members.filter((m) => m.teamRole === 'manager').length,
          teamLeads: members.filter((m) => m.teamRole === 'team_lead').length,
          employees: members.filter((m) => m.teamRole === 'employee').length,
          total: members.length,
        },
      };
    });

    return sendSuccess(res, { teams: enriched });
  } catch (err) {
    return next(err);
  }
}

export async function getTeamById(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const team = await Team.findOne({ _id: req.params.id, companyId })
      .populate('departmentId', 'name')
      .lean();
    if (!team) return next(Errors.notFound('Team not found'));

    if (req.auth.role !== 'company_admin') {
      const { teamRoleMap } = getUserTeamContext(req.auth);
      if (!teamRoleMap.has(team._id.toString())) {
        return next(Errors.forbidden('You do not belong to this team'));
      }
    }

    const memberships = await TeamMembership.find({
      companyId,
      teamId: team._id,
      status: 'active',
    })
      .populate('userId', 'name email')
      .lean();

    const compMemberships = await CompanyMembership.find({
      companyId,
      userId: { $in: memberships.map((m) => m.userId?._id).filter(Boolean) },
    })
      .select('userId employeeId jobTitle role')
      .lean();
    const empMap = new Map(compMemberships.map((c) => [c.userId.toString(), c]));

    const members = memberships
      .filter((m) => m.userId)
      .map((m) => {
        const cm = empMap.get(m.userId._id.toString());
        return {
          id: m._id,
          userId: m.userId._id,
          name: m.userId.name,
          email: m.userId.email,
          employeeId: cm?.employeeId || '',
          companyRole: cm?.role || '',
          jobTitle: cm?.jobTitle || '',
          teamRole: m.teamRole,
          joinedAt: m.joinedAt,
        };
      });

    return sendSuccess(res, { team: { ...team, members } });
  } catch (err) {
    return next(err);
  }
}

export async function updateTeam(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const team = await Team.findOne({ _id: req.params.id, companyId });
    if (!team) return next(Errors.notFound('Team not found'));

    const { name, description, departmentId, status } = req.body;
    if (departmentId) {
      const dept = await Department.findOne({ _id: departmentId, companyId }).lean();
      if (!dept) return next(Errors.badRequest('Department not found in this company'));
    }

    if (name !== undefined) team.name = name;
    if (description !== undefined) team.description = description;
    if (departmentId !== undefined) team.departmentId = departmentId || null;
    if (status !== undefined) team.status = status;
    await team.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team.updated',
      resourceType: 'Team',
      resourceId: team._id,
      metadata: { name: team.name, status: team.status },
    });

    return sendSuccess(res, { team }, 'Team updated');
  } catch (err) {
    return next(err);
  }
}

export async function addTeamMember(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const teamId = req.params.id;
    const { userId, teamRole } = req.body;

    const [team, companyMember] = await Promise.all([
      Team.findOne({ _id: teamId, companyId }).lean(),
      CompanyMembership.findOne({ companyId, userId, status: 'active' }).lean(),
    ]);

    if (!team) return next(Errors.notFound('Team not found'));
    if (!companyMember) {
      return next(Errors.badRequest('User must be an active member of this company'));
    }

    let membership = await TeamMembership.findOne({ companyId, teamId, userId });
    if (membership) {
      if (membership.status === 'active') {
        return next(Errors.conflict('User is already an active member of this team'));
      }
      membership.status = 'active';
      membership.teamRole = teamRole;
      membership.joinedAt = new Date();
      membership.endedAt = null;
      await membership.save();
    } else {
      membership = await TeamMembership.create({
        companyId,
        teamId,
        userId,
        teamRole,
        status: 'active',
        joinedAt: new Date(),
      });
    }

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_membership.added',
      resourceType: 'TeamMembership',
      resourceId: membership._id,
      metadata: { teamId, userId, teamRole },
    });

    return sendSuccess(res, { membership }, 'Team member added', 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateTeamMember(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const { id: teamId, userId } = req.params;
    const { teamRole, status } = req.body;

    const membership = await TeamMembership.findOne({ companyId, teamId, userId });
    if (!membership) return next(Errors.notFound('Team membership not found'));

    const previousRole = membership.teamRole;
    if (teamRole !== undefined) membership.teamRole = teamRole;
    if (status !== undefined) {
      membership.status = status;
      membership.endedAt = status === 'inactive' ? new Date() : null;
    }
    await membership.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_membership.updated',
      resourceType: 'TeamMembership',
      resourceId: membership._id,
      metadata: { teamId, userId, previousRole, teamRole: membership.teamRole, status: membership.status },
    });

    return sendSuccess(res, { membership }, 'Team membership updated');
  } catch (err) {
    return next(err);
  }
}

export async function removeTeamMember(req, res, next) {
  try {
    const companyId = req.auth.companyId;
    const { id: teamId, userId } = req.params;

    const membership = await TeamMembership.findOne({
      companyId,
      teamId,
      userId,
      status: 'active',
    });
    if (!membership) return next(Errors.notFound('Active team membership not found'));

    // Preserve historical tasks/submissions/reviews by marking membership inactive
    membership.status = 'inactive';
    membership.endedAt = new Date();
    await membership.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'team_membership.removed',
      resourceType: 'TeamMembership',
      resourceId: membership._id,
      metadata: { teamId, userId },
    });

    return sendSuccess(res, { membership }, 'Team membership ended');
  } catch (err) {
    return next(err);
  }
}
