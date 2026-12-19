import { Router } from 'express';
import {
  addTeamMember,
  createDepartment,
  createTeam,
  getTeamById,
  listDepartments,
  listTeams,
  removeTeamMember,
  updateDepartment,
  updateTeam,
  updateTeamMember,
} from '../controllers/organizationController.js';
import {
  authenticate,
  requireCompanyContext,
  requireCompanyRole,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  addTeamMemberSchema,
  createDepartmentSchema,
  createTeamSchema,
  updateDepartmentSchema,
  updateTeamMemberSchema,
  updateTeamSchema,
} from '../validators/companyValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

// Departments
router.post(
  '/departments',
  requireCompanyRole('company_admin'),
  validateBody(createDepartmentSchema),
  createDepartment
);
router.get('/departments', listDepartments);
router.patch(
  '/departments/:id',
  requireCompanyRole('company_admin'),
  validateBody(updateDepartmentSchema),
  updateDepartment
);

// Teams & Flexible Team Memberships
router.post(
  '/teams',
  requireCompanyRole('company_admin'),
  validateBody(createTeamSchema),
  createTeam
);
router.get('/teams', listTeams);
router.get('/teams/:id', getTeamById);
router.patch(
  '/teams/:id',
  requireCompanyRole('company_admin'),
  validateBody(updateTeamSchema),
  updateTeam
);
router.post(
  '/teams/:id/members',
  requireCompanyRole('company_admin'),
  validateBody(addTeamMemberSchema),
  addTeamMember
);
router.patch(
  '/teams/:id/members/:userId',
  requireCompanyRole('company_admin'),
  validateBody(updateTeamMemberSchema),
  updateTeamMember
);
router.delete(
  '/teams/:id/members/:userId',
  requireCompanyRole('company_admin'),
  removeTeamMember
);

export default router;
