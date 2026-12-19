import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Errors, AppError } from '../utils/errors.js';

export function signAuthToken({
  userId,
  companyId = null,
  tokenVersion = 0,
  membershipTokenVersion = 0,
  isPlatformMode = false,
}) {
  return jwt.sign(
    {
      sub: userId.toString(),
      cid: companyId ? companyId.toString() : null,
      tv: tokenVersion,
      mtv: membershipTokenVersion,
      pm: Boolean(isPlatformMode),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });
}

function extractToken(req) {
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function resolveAuthFromRequest(req) {
  const token = extractToken(req);
  if (!token) {
    throw Errors.unauthorized('Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw Errors.unauthorized('Invalid or expired session');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== 'active') {
    throw Errors.unauthorized('Account is inactive or unavailable');
  }

  if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
    throw Errors.unauthorized('Session has been revoked. Please sign in again.');
  }

  // Platform Super Admin context — explicitly isolated from company workspace data
  if (payload.pm === true) {
    if (!user.isPlatformSuperAdmin) {
      throw Errors.forbidden('Platform administrator authority required');
    }
    return {
      user,
      isPlatformMode: true,
      isPlatformSuperAdmin: true,
      company: null,
      companyId: null,
      membership: null,
      role: 'platform_super_admin',
      teamMemberships: [],
    };
  }

  if (!payload.cid) {
    throw Errors.unauthorized('Workspace context is missing from session');
  }

  const company = await Company.findById(payload.cid);
  if (!company) {
    throw Errors.unauthorized('Workspace not found');
  }

  if (company.status !== 'active') {
    throw new AppError(
      403,
      'COMPANY_INACTIVE',
      `Workspace access is blocked because company status is "${company.status}".`
    );
  }

  const membership = await CompanyMembership.findOne({
    companyId: company._id,
    userId: user._id,
    status: 'active',
  });

  if (!membership) {
    throw Errors.forbidden('Active company membership is required');
  }

  if ((membership.tokenVersion || 0) !== (payload.mtv || 0)) {
    throw Errors.unauthorized(
      'Your session for this workspace has been revoked. Please sign in again.'
    );
  }

  const teamMemberships = await TeamMembership.find({
    companyId: company._id,
    userId: user._id,
    status: 'active',
  }).lean();

  return {
    user,
    isPlatformMode: false,
    isPlatformSuperAdmin: false,
    company,
    companyId: company._id,
    membership,
    role: membership.role,
    teamMemberships,
  };
}

export async function authenticate(req, _res, next) {
  try {
    req.auth = await resolveAuthFromRequest(req);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Best-effort authentication for idempotent endpoints like logout so expired or invalid
 * cookies still allow cookie clearing without failing with HTTP 401.
 */
export async function optionalAuthenticate(req, _res, next) {
  try {
    req.auth = await resolveAuthFromRequest(req);
  } catch {
    req.auth = null;
  }
  return next();
}

export function requirePlatformSuperAdmin(req, _res, next) {
  if (!req.auth?.isPlatformMode || !req.auth?.isPlatformSuperAdmin) {
    return next(Errors.forbidden('Platform Super Admin access required'));
  }
  return next();
}

export function requireCompanyContext(req, _res, next) {
  if (req.auth?.isPlatformMode || !req.auth?.companyId || !req.auth?.membership) {
    return next(Errors.forbidden('Active company workspace context required'));
  }
  return next();
}

export function requirePasswordChanged(req, _res, next) {
  if (req.auth?.user?.mustChangePassword) {
    const err = Errors.forbidden('Password change required before accessing workspace resources');
    err.code = 'PASSWORD_CHANGE_REQUIRED';
    return next(err);
  }
  return next();
}

export function requireCompanyRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth?.companyId || !req.auth?.membership) {
      return next(Errors.forbidden('Company membership context required'));
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(Errors.forbidden('You do not have permission for this company action'));
    }
    return next();
  };
}
