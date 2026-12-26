import { param, query } from 'express-validator';
import { Router } from 'express';
import requireAuth from '../middleware/requireAuth.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  clearNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notificationController.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('offset').optional().isInt({ min: 0 }).toInt(),
  validateRequest,
  listNotifications,
);
router.patch('/read-all', markAllNotificationsRead);
router.delete('/', clearNotifications);
router.patch(
  '/:id',
  param('id').isMongoId().withMessage('The notification ID is invalid.'),
  validateRequest,
  markNotificationRead,
);

export default router;
