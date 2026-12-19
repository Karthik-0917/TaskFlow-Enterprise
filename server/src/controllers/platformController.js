import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Company, COMPANY_STATUSES } from '../models/Company.js';
import { CompanyRegistration } from '../models/CompanyRegistration.js';
import { User } from '../models/User.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Team } from '../models/Team.js';
import { Project } from '../models/Project.js';
import { AuditLog } from '../models/AuditLog.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';

function generateTemporaryPassword() {
  return `Tf!${crypto.randomBytes(6).toString('base64url')}9a`;
}

const VALID_COMPANY_TRANSITIONS = {
  pending: ['approved', 'active', 'rejected'],
  approved: ['active', 'suspended', 'deactivated'],
  active: ['suspended', 'deactivated'],
  suspended: ['active', 'deactivated'],
  deactivated: ['active'],
  rejected: [],
};

export async function listRegistrations(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [items, total] = await Promise.all([
      CompanyRegistration.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('reviewedBy', 'name email')
        .populate('provisionedCompanyId', 'name slug status')
        .lean(),
      CompanyRegistration.countDocuments(filter),
    ]);

    return sendSuccess(
      res,
      { registrations: items },
      'Registrations retrieved',
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (err) {
    return next(err);
  }
}

export async function getRegistrationById(req, res, next) {
  try {
    const registration = await CompanyRegistration.findById(req.params.id)
      .populate('reviewedBy', 'name email')
      .populate('provisionedCompanyId', 'name slug status')
      .lean();
    if (!registration) {
      return next(Errors.notFound('Registration request not found'));
    }
    return sendSuccess(res, { registration });
  } catch (err) {
    return next(err);
  }
}

export async function approveRegistration(req, res, next) {
  let registrationLocked = false;
  let createdCompanyId = null;
  let createdUserId = null;
  let createdMembershipId = null;

  try {
    const { adminEmployeeId, temporaryPassword, reviewNotes } = req.body;

    // Atomic conditional transition ensures repeated approvals cannot provision twice
    const registration = await CompanyRegistration.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      {
        $set: {
          status: 'approved',
          reviewedBy: req.auth.user._id,
          reviewedAt: new Date(),
          reviewNotes,
        },
      },
      { new: true }
    );

    if (!registration) {
      const existing = await CompanyRegistration.findById(req.params.id).lean();
      if (!existing) {
        return next(Errors.notFound('Registration request not found'));
      }
      return next(
        Errors.conflict(
          `Registration request has already been processed (current status: ${existing.status})`
        )
      );
    }
    registrationLocked = true;

    try {
      const existingSlugCompany = await Company.findOne({ slug: registration.desiredSlug }).lean();
      if (existingSlugCompany) {
        throw Errors.conflict(`Workspace slug "${registration.desiredSlug}" is already taken`);
      }

      const normalizedEmail = registration.businessEmail.toLowerCase();
      let adminUser = await User.findOne({ email: normalizedEmail });
      if (adminUser?.isPlatformSuperAdmin) {
        throw Errors.badRequest(
          'Platform Super Admin email cannot be provisioned as a Company Admin'
        );
      }

      const company = await Company.create({
        name: registration.companyName,
        slug: registration.desiredSlug,
        industry: registration.contactDetails?.industry || 'Technology',
        status: 'active',
        statusReason: 'Provisioned from approved registration',
        createdBy: req.auth.user._id,
      });
      createdCompanyId = company._id;

      let issuedTemporaryPassword = null;
      if (!adminUser) {
        issuedTemporaryPassword = temporaryPassword || generateTemporaryPassword();
        const passwordHash = await bcrypt.hash(issuedTemporaryPassword, 12);
        adminUser = await User.create({
          name: registration.contactName,
          email: normalizedEmail,
          passwordHash,
          status: 'active',
          mustChangePassword: true,
        });
        createdUserId = adminUser._id;
      }

      const membership = await CompanyMembership.create({
        companyId: company._id,
        userId: adminUser._id,
        role: 'company_admin',
        employeeId: (adminEmployeeId || 'ADM-001').toUpperCase(),
        jobTitle: 'Company Administrator',
        status: 'active',
      });
      createdMembershipId = membership._id;

      registration.provisionedCompanyId = company._id;
      await registration.save();

      await recordAudit({
        companyId: null,
        actor: req.auth.user,
        actorRole: 'platform_super_admin',
        action: 'company_registration.approved',
        resourceType: 'CompanyRegistration',
        resourceId: registration._id,
        metadata: {
          provisionedCompanyId: company._id,
          companySlug: company.slug,
          adminEmployeeId: membership.employeeId,
        },
      });

      return sendSuccess(
        res,
        {
          registration,
          company,
          initialAdmin: {
            userId: adminUser._id,
            name: adminUser.name,
            email: adminUser.email,
            employeeId: membership.employeeId,
            workspaceSlug: company.slug,
            mustChangePassword: adminUser.mustChangePassword,
            ...(issuedTemporaryPassword ? { temporaryPassword: issuedTemporaryPassword } : {}),
          },
        },
        'Company approved and workspace provisioned',
        201
      );
    } catch (provisionErr) {
      // Compensating rollback so failed provisioning never leaves partial records
      if (createdMembershipId) {
        await CompanyMembership.deleteOne({ _id: createdMembershipId }).catch(() => {});
      }
      if (createdCompanyId) {
        await Company.deleteOne({ _id: createdCompanyId }).catch(() => {});
      }
      if (createdUserId) {
        await User.deleteOne({ _id: createdUserId }).catch(() => {});
      }
      if (registrationLocked) {
        await CompanyRegistration.findByIdAndUpdate(registration._id, {
          $set: {
            status: 'pending',
            reviewedBy: null,
            reviewedAt: null,
            reviewNotes: '',
            provisionedCompanyId: null,
          },
        }).catch(() => {});
      }
      throw provisionErr;
    }
  } catch (err) {
    return next(err);
  }
}

export async function rejectRegistration(req, res, next) {
  try {
    const { reviewNotes } = req.body;
    const registration = await CompanyRegistration.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          reviewedBy: req.auth.user._id,
          reviewedAt: new Date(),
          reviewNotes,
        },
      },
      { new: true }
    );

    if (!registration) {
      const existing = await CompanyRegistration.findById(req.params.id).lean();
      if (!existing) {
        return next(Errors.notFound('Registration request not found'));
      }
      return next(
        Errors.conflict(
          `Registration request has already been processed (current status: ${existing.status})`
        )
      );
    }

    await recordAudit({
      companyId: null,
      actor: req.auth.user,
      actorRole: 'platform_super_admin',
      action: 'company_registration.rejected',
      resourceType: 'CompanyRegistration',
      resourceId: registration._id,
      metadata: { companyName: registration.companyName, reason: reviewNotes },
    });

    return sendSuccess(res, { registration }, 'Registration request rejected');
  } catch (err) {
    return next(err);
  }
}

export async function createManualCompany(req, res, next) {
  try {
    const {
      name,
      slug,
      industry,
      status,
      adminName,
      adminEmail,
      adminEmployeeId,
      temporaryPassword,
    } = req.body;

    const normalizedSlug = slug.toLowerCase();
    const existing = await Company.findOne({ slug: normalizedSlug }).lean();
    if (existing) {
      return next(Errors.conflict(`Workspace slug "${normalizedSlug}" already exists`));
    }

    const normalizedEmail = adminEmail.toLowerCase();
    const preExistingUser = await User.findOne({ email: normalizedEmail });
    if (preExistingUser?.isPlatformSuperAdmin) {
      return next(
        Errors.badRequest('Platform Super Admin email cannot be provisioned as a Company Admin')
      );
    }

    const passwordHash = preExistingUser ? null : await bcrypt.hash(temporaryPassword, 12);
    const companyPayload = {
      name,
      slug: normalizedSlug,
      industry,
      status: status || 'active',
      statusReason: 'Manually provisioned by Platform Super Admin',
      createdBy: req.auth.user._id,
    };
    const membershipEmployeeId = (adminEmployeeId || 'ADM-001').toUpperCase();

    let company;
    let adminUser = preExistingUser;
    let membership;

    const topologyType = mongoose.connection.getClient?.()?.topology?.description?.type;
    const supportsTransactions = ['ReplicaSetWithPrimary', 'Sharded', 'LoadBalanced'].includes(
      topologyType
    );

    if (supportsTransactions) {
      const txSession = await mongoose.startSession();
      try {
        await txSession.withTransaction(async () => {
          const [createdCompany] = await Company.create([companyPayload], { session: txSession });
          company = createdCompany;

          if (!adminUser) {
            const [createdUser] = await User.create(
              [
                {
                  name: adminName,
                  email: normalizedEmail,
                  passwordHash,
                  status: 'active',
                  mustChangePassword: true,
                },
              ],
              { session: txSession }
            );
            adminUser = createdUser;
          }

          const [createdMembership] = await CompanyMembership.create(
            [
              {
                companyId: company._id,
                userId: adminUser._id,
                role: 'company_admin',
                employeeId: membershipEmployeeId,
                jobTitle: 'Company Administrator',
                status: 'active',
              },
            ],
            { session: txSession }
          );
          membership = createdMembership;
        });
      } finally {
        await txSession.endSession().catch(() => {});
      }
    } else {
      let createdCompanyId = null;
      let createdUserId = null;
      let createdMembershipId = null;

      try {
        company = await Company.create(companyPayload);
        createdCompanyId = company._id;

        if (!adminUser) {
          adminUser = await User.create({
            name: adminName,
            email: normalizedEmail,
            passwordHash,
            status: 'active',
            mustChangePassword: true,
          });
          createdUserId = adminUser._id;
        }

        membership = await CompanyMembership.create({
          companyId: company._id,
          userId: adminUser._id,
          role: 'company_admin',
          employeeId: membershipEmployeeId,
          jobTitle: 'Company Administrator',
          status: 'active',
        });
        createdMembershipId = membership._id;
      } catch (provisionErr) {
        if (createdMembershipId) {
          await CompanyMembership.deleteOne({ _id: createdMembershipId }).catch(() => {});
        }
        if (createdCompanyId) {
          await Company.deleteOne({ _id: createdCompanyId }).catch(() => {});
        }
        if (createdUserId) {
          await User.deleteOne({ _id: createdUserId }).catch(() => {});
        }
        throw provisionErr;
      }
    }

    await recordAudit({
      companyId: null,
      actor: req.auth.user,
      actorRole: 'platform_super_admin',
      action: 'company.manually_created',
      resourceType: 'Company',
      resourceId: company._id,
      metadata: { slug: company.slug, status: company.status, adminEmail: normalizedEmail },
    });

    return sendSuccess(
      res,
      {
        company,
        initialAdmin: {
          userId: adminUser._id,
          name: adminUser.name,
          email: adminUser.email,
          employeeId: membership.employeeId,
          workspaceSlug: company.slug,
          mustChangePassword: adminUser.mustChangePassword,
        },
      },
      'Company manually created and initial Company Admin provisioned',
      201
    );
  } catch (err) {
    return next(err);
  }
}

export async function listCompanies(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && COMPANY_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { slug: rx }];
    }

    const [companies, total, activeCount, suspendedCount] = await Promise.all([
      Company.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Company.countDocuments(filter),
      filter.status && filter.status !== 'active'
        ? Promise.resolve(0)
        : Company.countDocuments({ ...filter, status: 'active' }),
      filter.status && !['suspended', 'deactivated'].includes(filter.status)
        ? Promise.resolve(0)
        : Company.countDocuments({
            ...filter,
            status: filter.status || { $in: ['suspended', 'deactivated'] },
          }),
    ]);

    // Operational metadata counts only — no private work content exposed
    const companyIds = companies.map((c) => c._id);
    const [memberCounts, teamCounts] = await Promise.all([
      CompanyMembership.aggregate([
        { $match: { companyId: { $in: companyIds }, status: 'active' } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ]),
      Team.aggregate([
        { $match: { companyId: { $in: companyIds }, status: 'active' } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ]),
    ]);

    const memberMap = new Map(memberCounts.map((m) => [m._id.toString(), m.count]));
    const teamMap = new Map(teamCounts.map((t) => [t._id.toString(), t.count]));

    const enriched = companies.map((c) => ({
      ...c,
      operationalStats: {
        activeMembers: memberMap.get(c._id.toString()) || 0,
        activeTeams: teamMap.get(c._id.toString()) || 0,
      },
    }));

    return sendSuccess(
      res,
      { companies: enriched },
      'Companies retrieved',
      200,
      {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        summary: { activeCount, suspendedCount },
      }
    );
  } catch (err) {
    return next(err);
  }
}

export async function getCompanyDetails(req, res, next) {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return next(Errors.notFound('Company not found'));
    }

    const [activeMembers, activeTeams, totalProjects] = await Promise.all([
      CompanyMembership.countDocuments({ companyId: company._id, status: 'active' }),
      Team.countDocuments({ companyId: company._id, status: 'active' }),
      Project.countDocuments({ companyId: company._id }),
    ]);

    return sendSuccess(res, {
      company: {
        ...company,
        operationalStats: { activeMembers, activeTeams, totalProjects },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateCompanyStatus(req, res, next) {
  try {
    const { status, reason } = req.body;
    const company = await Company.findById(req.params.id);
    if (!company) {
      return next(Errors.notFound('Company not found'));
    }

    if (company.status === status) {
      return sendSuccess(res, { company }, `Company is already "${status}"`);
    }

    const allowed = VALID_COMPANY_TRANSITIONS[company.status] || [];
    if (!allowed.includes(status)) {
      return next(
        Errors.badRequest(
          `Invalid company status transition from "${company.status}" to "${status}".`
        )
      );
    }

    const previousStatus = company.status;
    company.status = status;
    company.statusReason = reason;
    await company.save();

    await recordAudit({
      companyId: null,
      actor: req.auth.user,
      actorRole: 'platform_super_admin',
      action: 'company.status_changed',
      resourceType: 'Company',
      resourceId: company._id,
      metadata: { previousStatus, newStatus: status, reason },
    });

    return sendSuccess(res, { company }, `Company status updated to "${status}"`);
  } catch (err) {
    return next(err);
  }
}

export async function listPlatformAuditLogs(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { companyId: null };
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);

    return sendSuccess(res, { logs }, 'Platform audit logs retrieved', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    return next(err);
  }
}
