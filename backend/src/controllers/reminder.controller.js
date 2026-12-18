const reminderService = require('../services/reminder.service');
const { runAutomationCycle } = require('../services/automation/reminder-engine.service');

async function pendingFollowup(req, res, next) {
  try {
    const result = await reminderService.listPendingWithFollowup({
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function index(req, res, next) {
  try {
    const result = await reminderService.listReminders({
      status: req.query.status,
      dueOnly: req.query.dueOnly === 'true',
      transactionId: req.query.transactionId,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function history(req, res, next) {
  try {
    const data = await reminderService.getTransactionFollowupHistory(req.params.transactionId);
    res.json({ ok: true, ...data });
  } catch (err) {
    next(err);
  }
}

async function confirmPaid(req, res, next) {
  try {
    const result = await reminderService.confirmPaid(
      req.params.id,
      req.body,
      req.user,
      req.ip
    );
    res.json({
      ok: true,
      message:
        Number(result.transaction.balanceDue) === 0
          ? 'Pago confirmado. La deuda quedó completamente saldada.'
          : 'Abono confirmado. Se mantiene el seguimiento por el saldo restante.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

async function confirmUnpaid(req, res, next) {
  try {
    const reminder = await reminderService.confirmUnpaid(
      req.params.id,
      req.body,
      req.user,
      req.ip
    );
    res.json({
      ok: true,
      message: `Seguimiento actualizado. Próximo recordatorio: ${reminder.nextFollowupDate}.`,
      reminder,
    });
  } catch (err) {
    next(err);
  }
}

async function postpone(req, res, next) {
  try {
    const reminder = await reminderService.postponeReminder(
      req.params.id,
      req.body,
      req.user,
      req.ip
    );
    res.json({
      ok: true,
      message: `Recordatorio pospuesto para el ${reminder.nextFollowupDate}.`,
      reminder,
    });
  } catch (err) {
    next(err);
  }
}

async function runNow(req, res, next) {
  try {
    const result = await runAutomationCycle({ trigger: 'manual_admin' });
    res.json({
      ok: true,
      message: 'Ciclo de recordatorios y notificaciones ejecutado.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  pendingFollowup,
  index,
  history,
  confirmPaid,
  confirmUnpaid,
  postpone,
  runNow,
};
