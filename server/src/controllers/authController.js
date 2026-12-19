import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../middleware/auth.js';

function buildUserCapabilities(auth) {
  if (auth.isPlatformMode) {
    return {
      isPlatformSuperAdmin: true,
      canManagePlatform: true,
      companyRole: null,
      teamRoles: [],
    };
  }

  const teamRoles = (auth.teamMemberships || []).map((tm) => ({
    teamId: tm.teamId,
    teamRole: tm.teamRole,
  }));
  const isAnyTeamManager = teamRoles.some((t) => t.teamRole === 'manager');
  const isAnyTeamLead = teamRoles.some((t) => t.teamRole === 'team_lead');

  return {
    isPlatformSuperAdmin: false,
    canManagePlatform: false,
    companyRole: auth.role,
    isCompanyAdmin: auth.role === 'company_admin',
    isManager: auth.role === 'manager' || isAnyTeamManager,
    isTeamLead: auth.role === 'team_lead' || isAnyTeamLead,
    teamRoles,
  };
}

async function getUserOtherCompanies(userId) {
  const memberships = await CompanyMembership.find({ userId, status: 'active' })
    .populate('companyId', 'name slug status logoUrl')
    .lean();
  return memberships
    .filter((m) => m.companyId && m.companyId.status === 'active')
    .map((m) => ({
      companyId: m.companyId._id,
      name: m.companyId.name,
      slug: m.companyId.slug,
      role: m.role,
      employeeId: m.employeeId,
    }));
}

export async function login(req, res, next) {
  try {
    const { mode, workspaceSlug, employeeId, email, password } = req.body;

    if (mode === 'platform') {
      const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
      if (!user || !user.isPlatformSuperAdmin) {
        return next(Errors.unauthorized('Invalid credentials'));
      }

      const validPassword = await bcrypt.compare(password, user.passwordHash);
      if (!validPassword) {
        return next(Errors.unauthorized('Invalid credentials'));
      }

      if (user.status !== 'active') {
        return next(Errors.forbidden('Administrator account is inactive'));
      }

      user.lastLoginAt = new Date();
      await user.save();

      const token = signAuthToken({
        userId: user._id,
        tokenVersion: user.tokenVersion,
        isPlatformMode: true,
      });
      setAuthCookie(res, token);

      await recordAudit({
        actor: user,
        actorRole: 'platform_super_admin',
        action: 'auth.platform_login',
        resourceType: 'User',
        resourceId: user._id,
      });

      return sendSuccess(
        res,
        {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            mustChangePassword: user.mustChangePassword,
            themePreference: user.themePreference,
            isPlatformSuperAdmin: true,
          },
          isPlatformMode: true,
          company: null,
          membership: null,
          teamMemberships: [],
          capabilities: {
            isPlatformSuperAdmin: true,
            canManagePlatform: true,
          },
        },
        'Platform Super Admin signed in'
      );
    }

    // Workspace login: company slug + employeeId + password
    const company = await Company.findOne({ slug: workspaceSlug.toLowerCase() });
    if (!company) {
      return next(Errors.unauthorized('Invalid credentials'));
    }

    const membership = await CompanyMembership.findOne({
      companyId: company._id,
      employeeId: employeeId.toUpperCase(),
    });
    if (!membership) {
      return next(Errors.unauthorized('Invalid credentials'));
    }

    const user = await User.findById(membership.userId).select('+passwordHash');
    if (!user) {
      return next(Errors.unauthorized('Invalid credentials'));
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return next(Errors.unauthorized('Invalid credentials'));
    }

    if (company.status !== 'active') {
      return next(
        Errors.forbidden(
          `Workspace access is currently blocked because company status is "${company.status}".`
        )
      );
    }

    if (user.status !== 'active' || membership.status !== 'active') {
      return next(Errors.forbidden('Your account or company membership is inactive.'));
    }

    user.lastLoginAt = new Date();
    await user.save();

    const teamMemberships = await TeamMembership.find({
      companyId: company._id,
      userId: user._id,
      status: 'active',
    })
      .populate('teamId', 'name status')
      .lean();

    const token = signAuthToken({
      userId: user._id,
      companyId: company._id,
      tokenVersion: user.tokenVersion,
      membershipTokenVersion: membership.tokenVersion || 0,
      isPlatformMode: false,
    });
    setAuthCookie(res, token);

    const otherCompanies = await getUserOtherCompanies(user._id);

    await recordAudit({
      companyId: company._id,
      actor: user,
      actorRole: membership.role,
      action: 'auth.login',
      resourceType: 'CompanyMembership',
      resourceId: membership._id,
      metadata: { employeeId: membership.employeeId },
    });

    const authShape = {
      isPlatformMode: false,
      role: membership.role,
      teamMemberships,
    };

    return sendSuccess(
      res,
      {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mustChangePassword: user.mustChangePassword,
          themePreference: user.themePreference,
          isPlatformSuperAdmin: false,
        },
        isPlatformMode: false,
        company: {
          id: company._id,
          name: company.name,
          slug: company.slug,
          status: company.status,
          industry: company.industry,
          settings: company.settings,
        },
        membership: {
          id: membership._id,
          role: membership.role,
          employeeId: membership.employeeId,
          jobTitle: membership.jobTitle,
          status: membership.status,
        },
        teamMemberships,
        otherCompanies,
        capabilities: buildUserCapabilities(authShape),
      },
      'Signed in successfully'
    );
  } catch (err) {
    return next(err);
  }
}

export async function switchCompany(req, res, next) {
  try {
    const { workspaceSlug } = req.body;
    const company = await Company.findOne({ slug: workspaceSlug.toLowerCase() });
    if (!company || company.status !== 'active') {
      return next(Errors.forbidden('Target workspace is unavailable or inactive'));
    }

    const membership = await CompanyMembership.findOne({
      companyId: company._id,
      userId: req.auth.user._id,
      status: 'active',
    });
    if (!membership) {
      return next(Errors.forbidden('You do not have an active membership in this workspace'));
    }

    const token = signAuthToken({
      userId: req.auth.user._id,
      companyId: company._id,
      tokenVersion: req.auth.user.tokenVersion,
      membershipTokenVersion: membership.tokenVersion || 0,
      isPlatformMode: false,
    });
    setAuthCookie(res, token);

    await recordAudit({
      companyId: company._id,
      actor: req.auth.user,
      actorRole: membership.role,
      action: 'auth.switch_company',
      resourceType: 'Company',
      resourceId: company._id,
    });

    return sendSuccess(res, { workspaceSlug: company.slug }, 'Switched workspace');
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.auth?.user) {
      await recordAudit({
        companyId: req.auth.companyId,
        actor: req.auth.user,
        actorRole: req.auth.role,
        action: 'auth.logout',
        resourceType: 'User',
        resourceId: req.auth.user._id,
      });
    }
    clearAuthCookie(res);
    return sendSuccess(res, {}, 'Logged out successfully');
  } catch (err) {
    return next(err);
  }
}

export async function getCurrentUser(req, res, next) {
  try {
    const { user, isPlatformMode, company, membership } = req.auth;

    if (isPlatformMode) {
      return sendSuccess(res, {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mustChangePassword: user.mustChangePassword,
          themePreference: user.themePreference,
          isPlatformSuperAdmin: true,
        },
        isPlatformMode: true,
        company: null,
        membership: null,
        teamMemberships: [],
        otherCompanies: [],
        capabilities: buildUserCapabilities(req.auth),
      });
    }

    const [teamMemberships, otherCompanies] = await Promise.all([
      TeamMembership.find({
        companyId: company._id,
        userId: user._id,
        status: 'active',
      })
        .populate('teamId', 'name status')
        .lean(),
      getUserOtherCompanies(user._id),
    ]);

    return sendSuccess(res, {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
        themePreference: user.themePreference,
        isPlatformSuperAdmin: false,
      },
      isPlatformMode: false,
      company: {
        id: company._id,
        name: company.name,
        slug: company.slug,
        status: company.status,
        industry: company.industry,
        settings: company.settings,
      },
      membership: {
        id: membership._id,
        role: membership.role,
        employeeId: membership.employeeId,
        jobTitle: membership.jobTitle,
        status: membership.status,
      },
      teamMemberships,
      otherCompanies,
      capabilities: buildUserCapabilities({ ...req.auth, teamMemberships }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (currentPassword === newPassword) {
      return next(Errors.validation('New password must differ from current password'));
    }

    const user = await User.findById(req.auth.user._id).select('+passwordHash');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      return next(Errors.unauthorized('Current password is incorrect'));
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.mustChangePassword = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Re-issue cookie with updated tokenVersion so active session remains valid
    const newToken = signAuthToken({
      userId: user._id,
      companyId: req.auth.companyId,
      tokenVersion: user.tokenVersion,
      membershipTokenVersion: req.auth.membership?.tokenVersion || 0,
      isPlatformMode: req.auth.isPlatformMode,
    });
    setAuthCookie(res, newToken);

    await recordAudit({
      companyId: req.auth.companyId,
      actor: user,
      actorRole: req.auth.role,
      action: 'auth.password_changed',
      resourceType: 'User',
      resourceId: user._id,
    });

    return sendSuccess(res, { mustChangePassword: false }, 'Password updated successfully');
  } catch (err) {
    return next(err);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    const { themePreference, name } = req.body;
    const updates = {};
    if (themePreference) updates.themePreference = themePreference;
    if (name) updates.name = name;

    const user = await User.findByIdAndUpdate(
      req.auth.user._id,
      { $set: updates },
      { new: true }
    );

    return sendSuccess(
      res,
      {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          themePreference: user.themePreference,
          mustChangePassword: user.mustChangePassword,
        },
      },
      'Preferences saved'
    );
  } catch (err) {
    return next(err);
  }
}
