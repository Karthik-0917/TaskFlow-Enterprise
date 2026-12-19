import { Router } from 'express';
import {
  createCompanyUser,
  getCompanyProfile,
  getCompanyUserById,
  listCompanyDirectory,
  listCompanyUsers,
  updateCompanyProfile,
  updateCompanyUser,
  updateCompanyUserStatus,
} from '../controllers/companyController.js';
import {
  authenticate,
  requireCompanyContext,
  requireCompanyRole,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createCompanyUserSchema,
  updateCompanyProfileSchema,
  updateCompanyUserSchema,
  updateUserStatusSchema,
} from '../validators/companyValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.get('/profile', getCompanyProfile);
router.patch(
  '/profile',
  requireCompanyRole('company_admin'),
  validateBody(updateCompanyProfileSchema),
  updateCompanyProfile
);

router.get('/directory', listCompanyDirectory);

router.post(
  '/users',
  requireCompanyRole('company_admin'),
  validateBody(createCompanyUserSchema),
  createCompanyUser
);
router.get('/users', requireCompanyRole('company_admin'), listCompanyUsers);
router.get('/users/:id', requireCompanyRole('company_admin'), getCompanyUserById);
router.patch(
  '/users/:id',
  requireCompanyRole('company_admin'),
  validateBody(updateCompanyUserSchema),
  updateCompanyUser
);
router.patch(
  '/users/:id/status',
  requireCompanyRole('company_admin'),
  validateBody(updateUserStatusSchema),
  updateCompanyUserStatus
);

export default router;
