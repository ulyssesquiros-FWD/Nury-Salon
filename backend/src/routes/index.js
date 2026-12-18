const { Router } = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const settingsRoutes = require('./settings.routes');
const dashboardRoutes = require('./dashboard.routes');
const clientRoutes = require('./client.routes');
const serviceRoutes = require('./service.routes');
const appointmentRoutes = require('./appointment.routes');
const transactionRoutes = require('./transaction.routes');
const paymentRoutes = require('./payment.routes');
const supplierRoutes = require('./supplier.routes');
const expenseRoutes = require('./expense.routes');
const financeRoutes = require('./finance.routes');
const aiRoutes = require('./ai.routes');
const reminderRoutes = require('./reminder.routes');
const notificationRoutes = require('./notification.routes');
const voiceRoutes = require('./voice.routes');

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/settings', settingsRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/clients', clientRoutes);
router.use('/services', serviceRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/transactions', transactionRoutes);
router.use('/payments', paymentRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/expenses', expenseRoutes);
router.use('/finance', financeRoutes);
router.use('/ai', aiRoutes);
router.use('/reminders', reminderRoutes);
router.use('/notifications', notificationRoutes);
router.use('/voice', voiceRoutes);

module.exports = router;
