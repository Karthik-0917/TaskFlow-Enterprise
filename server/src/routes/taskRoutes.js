import { Router } from 'express';
import {
  addTaskNote,
  assignTask,
  createTask,
  getTaskById,
  listTasks,
  updateTask,
} from '../controllers/taskController.js';
import { createSubmission } from '../controllers/submissionController.js';
import {
  authenticate,
  requireCompanyContext,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  addTaskNoteSchema,
  assignTaskSchema,
  createSubmissionSchema,
  createTaskSchema,
  updateTaskSchema,
} from '../validators/workValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.post('/', validateBody(createTaskSchema), createTask);
router.get('/', listTasks);
router.get('/:id', getTaskById);
router.patch('/:id', validateBody(updateTaskSchema), updateTask);
router.post('/:id/assign', validateBody(assignTaskSchema), assignTask);
router.post('/:id/notes', validateBody(addTaskNoteSchema), addTaskNote);
router.post('/:id/submissions', validateBody(createSubmissionSchema), createSubmission);

export default router;
