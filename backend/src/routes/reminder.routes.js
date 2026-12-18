const { Router } = require('express');
const reminderController = require('../controllers/reminder.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  confirmPaidSchema,
  confirmUnpaidSchema,
  postponeReminderSchema,
} = require('../validators/reminder.validator');

const router = Router();

router.use(authenticate);
router.get('/pending-followup', reminderController.pendingFollowup);
router.get('/', reminderController.index);
router.get('/transaction/:transactionId/history', reminderController.history);
router.post('/:id/confirm-paid', validate(confirmPaidSchema), reminderController.confirmPaid);
router.post('/:id/confirm-unpaid', validate(confirmUnpaidSchema), reminderController.confirmUnpaid);
router.post('/:id/postpone', validate(postponeReminderSchema), reminderController.postpone);
router.post('/run-now', requireRole('admin'), reminderController.runNow);

module.exports = router;
