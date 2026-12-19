import { Router } from 'express';
import { submitCompanyRegistration } from '../controllers/registrationController.js';
import { publicRegistrationLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { registerCompanySchema } from '../validators/authValidators.js';

const router = Router();

router.post(
  '/',
  publicRegistrationLimiter,
  validateBody(registerCompanySchema),
  submitCompanyRegistration
);

export default router;
