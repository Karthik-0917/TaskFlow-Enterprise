import { Company } from '../models/Company.js';
import { CompanyRegistration } from '../models/CompanyRegistration.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAudit } from '../utils/audit.js';

export async function submitCompanyRegistration(req, res, next) {
  try {
    const {
      companyName,
      desiredSlug,
      businessEmail,
      contactName,
      phone,
      industry,
      companySize,
      notes,
    } = req.body;

    const normalizedSlug = desiredSlug.toLowerCase();
    const normalizedEmail = businessEmail.toLowerCase();

    const [existingCompany, existingPending] = await Promise.all([
      Company.findOne({ slug: normalizedSlug }).lean(),
      CompanyRegistration.findOne({
        status: 'pending',
        $or: [{ desiredSlug: normalizedSlug }, { businessEmail: normalizedEmail }],
      }).lean(),
    ]);

    if (existingCompany) {
      return next(
        Errors.conflict(
          `Workspace slug "${normalizedSlug}" is already registered. Please choose another.`
        )
      );
    }

    if (existingPending) {
      return next(
        Errors.conflict(
          'A pending registration already exists for this workspace slug or business email.'
        )
      );
    }

    const registration = await CompanyRegistration.create({
      companyName,
      desiredSlug: normalizedSlug,
      businessEmail: normalizedEmail,
      contactName,
      contactDetails: {
        phone,
        industry,
        companySize,
        notes,
      },
      status: 'pending',
    });

    await recordAudit({
      companyId: null,
      actor: null,
      actorRole: 'public_applicant',
      action: 'company_registration.submitted',
      resourceType: 'CompanyRegistration',
      resourceId: registration._id,
      metadata: {
        companyName,
        desiredSlug: normalizedSlug,
        businessEmail: normalizedEmail,
      },
    });

    return sendSuccess(
      res,
      {
        registration: {
          id: registration._id,
          companyName: registration.companyName,
          desiredSlug: registration.desiredSlug,
          businessEmail: registration.businessEmail,
          contactName: registration.contactName,
          status: registration.status,
          createdAt: registration.createdAt,
        },
      },
      'Company registration submitted and pending Platform Super Admin approval.',
      201
    );
  } catch (err) {
    return next(err);
  }
}
