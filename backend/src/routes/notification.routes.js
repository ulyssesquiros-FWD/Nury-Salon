const { Router } = require('express');
const notificationController = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { updateNotificationStatusSchema } = require('../validators/notification.validator');

const router = Router();

router.use(authenticate);
router.get('/', notificationController.index);
router.get('/unread-count', notificationController.unreadCount);
router.patch(
  '/:id/status',
  validate(updateNotificationStatusSchema),
  notificationController.updateStatus
);
router.post('/mark-all-seen', notificationController.markAllSeen);

module.exports = router;
