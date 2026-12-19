import { Router } from 'express';
import {
  changePassword,
  getCurrentUser,
  login,
  logout,
  switchCompany,
  updatePreferences,
} from '../controllers/authController.js';
import { authenticate, optionalAuthenticate, requireCompanyContext } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  switchCompanySchema,
  updatePreferencesSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.post('/logout', optionalAuthenticate, logout);
router.get('/me', authenticate, getCurrentUser);
router.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
router.patch('/preferences', authenticate, validateBody(updatePreferencesSchema), updatePreferences);
router.post(
  '/switch-company',
  authenticate,
  requireCompanyContext,
  validateBody(switchCompanySchema),
  switchCompany
);

export default router;
