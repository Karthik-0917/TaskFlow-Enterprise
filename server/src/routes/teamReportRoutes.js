import { Router } from 'express';
import {
  amendApprovedTeamReport,
  createTeamReport,
  getTeamReportById,
  getTeamReportReviews,
  listTeamReports,
  reviewTeamReport,
  submitTeamReport,
  updateTeamReport,
} from '../controllers/teamReportController.js';
import {
  authenticate,
  requireCompanyContext,
  requirePasswordChanged,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createTeamReportSchema,
  reviewReportSchema,
  updateTeamReportSchema,
} from '../validators/workValidators.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.post('/', validateBody(createTeamReportSchema), createTeamReport);
router.get('/', listTeamReports);
router.get('/:id', getTeamReportById);
router.patch('/:id', validateBody(updateTeamReportSchema), updateTeamReport);
router.post('/:id/amend', amendApprovedTeamReport);
router.post('/:id/submit', submitTeamReport);
router.post('/:id/reviews', validateBody(reviewReportSchema), reviewTeamReport);
router.get('/:id/reviews', getTeamReportReviews);

export default router;
