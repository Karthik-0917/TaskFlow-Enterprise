import { Router } from 'express';
import {
  getSubmissionById,
  listSubmissions,
  reviewSubmission,
} from '../controllers/submissionController.js';
import {
  authenticate,
  requireCompanyContext,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { reviewDecisionSchema } from '../validators/workValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.get('/', listSubmissions);
router.get('/:id', getSubmissionById);
router.post('/:id/reviews', validateBody(reviewDecisionSchema), reviewSubmission);

export default router;
