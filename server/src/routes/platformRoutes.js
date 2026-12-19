import { Router } from 'express';
import {
  approveRegistration,
  createManualCompany,
  getCompanyDetails,
  getRegistrationById,
  listCompanies,
  listPlatformAuditLogs,
  listRegistrations,
  rejectRegistration,
  updateCompanyStatus,
} from '../controllers/platformController.js';
import { authenticate, requirePlatformSuperAdmin } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  approveRegistrationSchema,
  createManualCompanySchema,
  rejectRegistrationSchema,
  updateCompanyStatusSchema,
} from '../validators/platformValidators.js';

const router = Router();

router.use(authenticate, requirePlatformSuperAdmin);

router.get('/registrations', listRegistrations);
router.get('/registrations/:id', getRegistrationById);
router.post(
  '/registrations/:id/approve',
  validateBody(approveRegistrationSchema),
  approveRegistration
);
router.post(
  '/registrations/:id/reject',
  validateBody(rejectRegistrationSchema),
  rejectRegistration
);

router.post('/companies', validateBody(createManualCompanySchema), createManualCompany);
router.get('/companies', listCompanies);
router.get('/companies/:id', getCompanyDetails);
router.patch('/companies/:id/status', validateBody(updateCompanyStatusSchema), updateCompanyStatus);

router.get('/audit-logs', listPlatformAuditLogs);

export default router;
