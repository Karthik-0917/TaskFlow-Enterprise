import bcrypt from 'bcryptjs';
import { Company } from '../models/Company.js';
import { User } from '../models/User.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Department } from '../models/Department.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';

async function generateNextEmployeeId(company) {
  const prefix = (company.settings?.employeeIdPrefix || 'EMP').toUpperCase();
  const count = await CompanyMembership.countDocuments({ companyId: company._id });
  let candidateNum = count + 1;
  while (candidateNum < count + 500) {
    const candidate = `${prefix}-${String(candidateNum).padStart(3, '0')}`;
    const exists = await CompanyMembership.exists({
      companyId: company._id,
      employeeId: candidate,
    });
    if (!exists) return candidate;
    candidateNum += 1;
  }
  return `${prefix}-${Date.now().toString().slice(-5)}`;
}

export async function getCompanyProfile(req, res, next) {
  try {
    const company = await Company.findById(req.auth.companyId).lean();
    if (!company) return next(Errors.notFound('Company not found'));
    return sendSuccess(res, { company });
  } catch (err) {
    return next(err);
  }
}

export async function updateCompanyProfile(req, res, next) {
  try {
    const { name, industry, logoUrl, settings } = req.body;
    const company = await Company.findById(req.auth.companyId);
    if (!company) return next(Errors.notFound('Company not found'));

    if (name !== undefined) company.name = name;
    if (industry !== undefined) company.industry = industry;
    if (logoUrl !== undefined) company.logoUrl = logoUrl;
    if (settings) {
      company.settings = {
        ...(company.settings?.toObject ? company.settings.toObject() : company.settings),
        ...settings,
      };
    }

    await company.save();

    await recordAudit({
      companyId: company._id,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'company.profile_updated',
      resourceType: 'Company',
      resourceId: company._id,
      metadata: { updatedFields: Object.keys(req.body) },
    });

    return sendSuccess(res, { company }, 'Company profile updated');
  } catch (err) {
    return next(err);
  }
}

export async function createCompanyUser(req, res, next) {
  try {
    const { name, email, employeeId, role, jobTitle, departmentId, temporaryPassword } = req.body;
    const companyId = req.auth.companyId;
    const normalizedEmail = email.toLowerCase();

    if (departmentId) {
      const dept = await Department.findOne({
        _id: departmentId,
        companyId,
        status: 'active',
      }).lean();
      if (!dept) {
        return next(Errors.badRequest('Selected department does not exist in this company'));
      }
    }

    const finalEmployeeId = employeeId
      ? employeeId.toUpperCase()
      : await generateNextEmployeeId(req.auth.company);

    const dupEmpId = await CompanyMembership.findOne({
      companyId,
      employeeId: finalEmployeeId,
    }).lean();
    if (dupEmpId) {
      return next(Errors.conflict(`Employee ID "${finalEmployeeId}" already exists in this company`));
    }

    let user = await User.findOne({ email: normalizedEmail });
    if (user) {
      if (user.isPlatformSuperAdmin) {
        return next(Errors.badRequest('Platform Super Admin email cannot be enrolled as a company employee'));
      }
      const existingMembership = await CompanyMembership.findOne({
        companyId,
        userId: user._id,
      }).lean();
      if (existingMembership) {
        return next(Errors.conflict('This user already belongs to this company'));
      }
    } else {
      const passwordHash = await bcrypt.hash(temporaryPassword, 12);
      user = await User.create({
        name,
        email: normalizedEmail,
        passwordHash,
        status: 'active',
        mustChangePassword: true,
      });
    }

    const membership = await CompanyMembership.create({
      companyId,
      userId: user._id,
      role,
      employeeId: finalEmployeeId,
      jobTitle,
      departmentId: departmentId || null,
      status: 'active',
    });

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'company_user.created',
      resourceType: 'CompanyMembership',
      resourceId: membership._id,
      metadata: { employeeId: finalEmployeeId, role, email: normalizedEmail },
    });

    return sendSuccess(
      res,
      {
        member: {
          id: membership._id,
          userId: user._id,
          name: user.name,
          email: user.email,
          employeeId: membership.employeeId,
          role: membership.role,
          jobTitle: membership.jobTitle,
          departmentId: membership.departmentId,
          status: membership.status,
          mustChangePassword: user.mustChangePassword,
          createdAt: membership.createdAt,
        },
      },
      'Employee account created',
      201
    );
  } catch (err) {
    return next(err);
  }
}

export async function listCompanyUsers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { companyId: req.auth.companyId };
    if (req.query.status && ['active', 'inactive'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.role) {
      filter.role = req.query.role;
    }

    const searchRaw = req.query.search?.trim();
    if (searchRaw) {
      const escaped = searchRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(escaped, 'i');
      const companyMemberUserIds = await CompanyMembership.distinct('userId', {
        companyId: req.auth.companyId,
      });
      const matchingUsers =
        companyMemberUserIds.length > 0
          ? await User.find({
              _id: { $in: companyMemberUserIds },
              $or: [{ name: rx }, { email: rx }],
            })
              .select('_id')
              .lean()
          : [];
      const matchingUserIds = matchingUsers.map((u) => u._id);
      filter.$or = [
        { employeeId: rx },
        ...(matchingUserIds.length > 0 ? [{ userId: { $in: matchingUserIds } }] : []),
      ];
    }

    const oversightRoles = ['company_admin', 'manager', 'team_lead'];
    const [memberships, total, activeCount, oversightCount] = await Promise.all([
      CompanyMembership.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'name email status mustChangePassword lastLoginAt')
        .populate('departmentId', 'name')
        .lean(),
      CompanyMembership.countDocuments(filter),
      filter.status && filter.status !== 'active'
        ? Promise.resolve(0)
        : CompanyMembership.countDocuments({ ...filter, status: 'active' }),
      filter.role && !oversightRoles.includes(filter.role)
        ? Promise.resolve(0)
        : CompanyMembership.countDocuments({
            ...filter,
            role: filter.role || { $in: oversightRoles },
          }),
    ]);

    const userIds = memberships.map((m) => m.userId?._id).filter(Boolean);
    const teamLinks = await TeamMembership.find({
      companyId: req.auth.companyId,
      userId: { $in: userIds },
      status: 'active',
    })
      .populate('teamId', 'name')
      .lean();

    const teamMap = new Map();
    for (const tl of teamLinks) {
      const uid = tl.userId.toString();
      if (!teamMap.has(uid)) teamMap.set(uid, []);
      if (tl.teamId) {
        teamMap.get(uid).push({
          teamId: tl.teamId._id,
          teamName: tl.teamId.name,
          teamRole: tl.teamRole,
        });
      }
    }

    const users = memberships.map((m) => ({
      id: m._id,
      userId: m.userId?._id,
      name: m.userId?.name || 'Unknown',
      email: m.userId?.email || '',
      employeeId: m.employeeId,
      role: m.role,
      jobTitle: m.jobTitle,
      department: m.departmentId ? { id: m.departmentId._id, name: m.departmentId.name } : null,
      status: m.status,
      mustChangePassword: m.userId?.mustChangePassword || false,
      lastLoginAt: m.userId?.lastLoginAt || null,
      teams: m.userId ? teamMap.get(m.userId._id.toString()) || [] : [],
      createdAt: m.createdAt,
    }));

    return sendSuccess(res, { users }, 'Company users retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      summary: { activeCount, oversightCount },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Lightweight active member directory for authorized Managers / Team Leads
 * when assigning tasks or picking project collaborators.
 */
export async function listCompanyDirectory(req, res, next) {
  try {
    const hasCompanyOversight = ['company_admin', 'manager', 'team_lead'].includes(req.auth.role);
    const hasTeamOversight = (req.auth.teamMemberships || []).some((tm) =>
      ['team_lead', 'manager'].includes(tm.teamRole)
    );

    if (!hasCompanyOversight && !hasTeamOversight) {
      const { getDirectOversightProjectIds } = await import('../utils/permissions.js');
      const directProjectIds = await getDirectOversightProjectIds(req.auth);
      if (directProjectIds.length === 0) {
        return next(Errors.forbidden('Insufficient permissions to access company directory'));
      }
    }

    const memberships = await CompanyMembership.find({
      companyId: req.auth.companyId,
      status: 'active',
    })
      .populate('userId', 'name email status')
      .lean();

    const members = memberships
      .filter((m) => m.userId && m.userId.status === 'active')
      .map((m) => ({
        userId: m.userId._id,
        name: m.userId.name,
        email: m.userId.email,
        employeeId: m.employeeId,
        role: m.role,
        jobTitle: m.jobTitle,
      }));

    return sendSuccess(res, { members });
  } catch (err) {
    return next(err);
  }
}

export async function getCompanyUserById(req, res, next) {
  try {
    const membership = await CompanyMembership.findOne({
      companyId: req.auth.companyId,
      $or: [{ _id: req.params.id }, { userId: req.params.id }],
    })
      .populate('userId', 'name email status mustChangePassword lastLoginAt')
      .populate('departmentId', 'name')
      .lean();

    if (!membership) {
      return next(Errors.notFound('Company user not found'));
    }

    const teams = await TeamMembership.find({
      companyId: req.auth.companyId,
      userId: membership.userId._id,
      status: 'active',
    })
      .populate('teamId', 'name status')
      .lean();

    return sendSuccess(res, {
      user: {
        id: membership._id,
        userId: membership.userId._id,
        name: membership.userId.name,
        email: membership.userId.email,
        employeeId: membership.employeeId,
        role: membership.role,
        jobTitle: membership.jobTitle,
        department: membership.departmentId,
        status: membership.status,
        teams,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateCompanyUser(req, res, next) {
  try {
    const { name, role, employeeId, jobTitle, departmentId } = req.body;
    const companyId = req.auth.companyId;

    const membership = await CompanyMembership.findOne({
      companyId,
      $or: [{ _id: req.params.id }, { userId: req.params.id }],
    });
    if (!membership) {
      return next(Errors.notFound('Company user not found'));
    }

    if (departmentId) {
      const dept = await Department.findOne({ _id: departmentId, companyId }).lean();
      if (!dept) {
        return next(Errors.badRequest('Department not found in this company'));
      }
    }

    if (employeeId && employeeId.toUpperCase() !== membership.employeeId) {
      const dup = await CompanyMembership.findOne({
        companyId,
        employeeId: employeeId.toUpperCase(),
        _id: { $ne: membership._id },
      }).lean();
      if (dup) {
        return next(Errors.conflict(`Employee ID "${employeeId}" is already in use`));
      }
      membership.employeeId = employeeId.toUpperCase();
    }

    const previousRole = membership.role;
    if (role !== undefined) {
      if (
        membership.userId.toString() === req.auth.user._id.toString() &&
        role !== 'company_admin'
      ) {
        return next(Errors.badRequest('You cannot demote your own active Company Admin role'));
      }
      membership.role = role;
    }
    if (jobTitle !== undefined) membership.jobTitle = jobTitle;
    if (departmentId !== undefined) membership.departmentId = departmentId || null;
    await membership.save();

    if (name !== undefined) {
      await User.findByIdAndUpdate(membership.userId, { $set: { name } });
    }

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'company_user.updated',
      resourceType: 'CompanyMembership',
      resourceId: membership._id,
      metadata: { previousRole, newRole: membership.role, employeeId: membership.employeeId },
    });

    return sendSuccess(res, { membership }, 'Company user updated');
  } catch (err) {
    return next(err);
  }
}

export async function updateCompanyUserStatus(req, res, next) {
  try {
    const { status } = req.body;
    const companyId = req.auth.companyId;

    const membership = await CompanyMembership.findOne({
      companyId,
      $or: [{ _id: req.params.id }, { userId: req.params.id }],
    });
    if (!membership) {
      return next(Errors.notFound('Company user not found'));
    }

    if (
      membership.userId.toString() === req.auth.user._id.toString() &&
      status === 'inactive'
    ) {
      return next(Errors.badRequest('You cannot deactivate your own Company Admin account'));
    }

    membership.status = status;
    // Increment membership-scoped tokenVersion on deactivation so only this company's sessions are revoked
    if (status === 'inactive') {
      membership.tokenVersion = (membership.tokenVersion || 0) + 1;
    }
    await membership.save();

    await recordAudit({
      companyId,
      actor: req.auth.user,
      actorRole: req.auth.role,
      action: 'company_user.status_changed',
      resourceType: 'CompanyMembership',
      resourceId: membership._id,
      metadata: { employeeId: membership.employeeId, status },
    });

    return sendSuccess(res, { membership }, `User status updated to "${status}"`);
  } catch (err) {
    return next(err);
  }
}
