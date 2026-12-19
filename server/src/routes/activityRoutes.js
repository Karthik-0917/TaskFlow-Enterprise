import { Router } from 'express';
import {
  getDashboardAnalytics,
  listAuditLogs,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/activityController.js';
import {
  authenticate,
  requireCompanyContext,
  requirePasswordChanged,
} from '../middleware/auth.js';

const router = Router();

router.use(authenticate, requireCompanyContext, requirePasswordChanged);

router.get('/notifications', listNotifications);
router.patch('/notifications/read-all', markAllNotificationsRead);
router.patch('/notifications/:id/read', markNotificationRead);
router.get('/audit-logs', listAuditLogs);
router.get('/analytics/dashboard', getDashboardAnalytics);

export default router;
