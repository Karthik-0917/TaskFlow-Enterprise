import { Router } from 'express';
import {
  addProjectMember,
  createProject,
  getProjectById,
  listProjects,
  removeProjectMember,
  updateProject,
} from '../controllers/projectController.js';
import {
  authenticate,
  requireCompanyContext,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  addProjectMemberSchema,
  createProjectSchema,
  updateProjectSchema,
} from '../validators/workValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.post('/', validateBody(createProjectSchema), createProject);
router.get('/', listProjects);
router.get('/:id', getProjectById);
router.patch('/:id', validateBody(updateProjectSchema), updateProject);
router.post('/:id/members', validateBody(addProjectMemberSchema), addProjectMember);
router.delete('/:id/members/:membershipId', removeProjectMember);

export default router;
