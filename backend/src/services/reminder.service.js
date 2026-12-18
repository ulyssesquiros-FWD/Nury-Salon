const { Op } = require('sequelize');
const {
  ActivityLog,
  BusinessSetting,
  Client,
  Notification,
  Payment,
  PaymentReminder,
  ServiceTransaction,
  ServiceTransactionItem,
  User,
} = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const transactionService = require('./transaction.service');
const {
  addDaysToDateString,
  diffCalendarDays,
  getCostaRicaDateString,
} = require('../utils/date');
const { roundMoney } = require('../utils/money');
const { buildPaymentFollowupMessage } = require('./messaging/whatsapp.provider');

async function listPendingWithFollowup({ page = 1, limit = 30 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const offset = (safePage - 1) * safeLimit;
  const today = getCostaRicaDateString();

  const [settings, { rows, count }] = await Promise.all([
    BusinessSetting.findOne({ attributes: ['businessName', 'reminderRepeatDays'] }),
    ServiceTransaction.findAndCountAll({
      where: {
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
      include: [
        { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
        {
          model: ServiceTransactionItem,
          as: 'items',
          attributes: ['id', 'serviceNameSnapshot'],
        },
        {
          model: Payment,
          as: 'payments',
          attributes: ['id', 'amount', 'paymentMethod', 'paidAt', 'notes'],
        },
        {
          model: PaymentReminder,
          as: 'reminders',
          order: [['id', 'DESC']],
        },
      ],
      distinct: true,
      order: [['serviceDate', 'ASC']],
      limit: safeLimit,
      offset,
    }),
  ]);

  const salonName = settings?.businessName || "Nury's Salon";

  const items = rows.map((tx) => {
    const plain = tx.toJSON();
    const reminders = (plain.reminders || []).sort((a, b) => b.id - a.id);
    const latestReminder = reminders[0] || null;
    const daysElapsed = Math.max(0, diffCalendarDays(plain.serviceDate, today));
    const suggestedMessage =
      latestReminder?.suggestedMessage ||
      buildPaymentFollowupMessage({
        clientName: plain.client?.fullName,
        businessName: salonName,
        balanceDue: plain.balanceDue,
      });

    return {
      ...plain,
      daysElapsed,
      latestReminder,
      nextReminderDate:
        latestReminder?.nextFollowupDate ||
        addDaysToDateString(plain.serviceDate, 1),
      suggestedMessage,
    };
  });

  const allPendingSum =
    (await ServiceTransaction.sum('balanceDue', {
      where: {
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
    })) || 0;

  return {
    items,
    totalPendingBalance: roundMoney(allPendingSum),
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(count / safeLimit) || 1,
    },
  };
}

async function listReminders({ status, dueOnly = false, transactionId, page = 1, limit = 30 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const offset = (safePage - 1) * safeLimit;
  const today = getCostaRicaDateString();

  const where = {};
  if (status) {
    where.status = status;
  } else if (dueOnly) {
    where.status = { [Op.in]: ['pending', 'notified'] };
    where.scheduledDate = { [Op.lte]: today };
  }
  if (transactionId) {
    where.transactionId = Number(transactionId);
  }

  const { rows, count } = await PaymentReminder.findAndCountAll({
    where,
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
      {
        model: ServiceTransaction,
        as: 'transaction',
        attributes: ['id', 'serviceDate', 'totalAmount', 'amountPaid', 'balanceDue', 'paymentStatus'],
      },
    ],
    order: [
      ['scheduledDate', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: safeLimit,
    offset,
  });

  return {
    items: rows,
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(count / safeLimit) || 1,
    },
  };
}

async function getTransactionFollowupHistory(transactionId) {
  const tx = await transactionService.getTransactionById(transactionId);
  const reminders = await PaymentReminder.findAll({
    where: { transactionId: tx.id },
    order: [['created_at', 'DESC']],
  });

  const userIds = [...new Set(reminders.map((r) => r.resolvedBy).filter(Boolean))];
  const users = userIds.length
    ? await User.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'fullName'] })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.fullName]));

  const reminderIds = reminders.map((r) => r.id);
  const activityLogs = await ActivityLog.findAll({
    where: {
      [Op.or]: [
        { entityType: 'service_transactions', entityId: tx.id },
        ...(reminderIds.length
          ? [{ entityType: 'payment_reminders', entityId: { [Op.in]: reminderIds } }]
          : []),
      ],
    },
    order: [['created_at', 'DESC']],
    limit: 30,
  });

  return {
    transaction: tx,
    reminders: reminders.map((r) => ({
      ...r.toJSON(),
      resolvedByName: r.resolvedBy ? userMap.get(r.resolvedBy) || null : null,
    })),
    payments: tx.payments || [],
    activityLogs,
  };
}

async function confirmPaid(reminderId, data, user, ipAddress = null) {
  const reminder = await PaymentReminder.findByPk(reminderId, {
    include: [{ model: ServiceTransaction, as: 'transaction' }],
  });
  if (!reminder) {
    throw new AppError('Recordatorio no encontrado.', 404);
  }
  if (!reminder.transaction) {
    throw new AppError('Operación financiera asociada no encontrada.', 404);
  }

  // Registrar el pago mediante el servicio financiero existente (transacción SQL segura)
  const paymentResult = await transactionService.registerPayment(
    {
      transactionId: reminder.transactionId,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      paidAt: data.paidAt,
      notes: data.notes,
    },
    user.id,
    ipAddress
  );

  const remainingBalance = roundMoney(paymentResult.transaction.balanceDue);

  await reminder.update({
    status: 'paid_confirmed',
    balanceSnapshot: remainingBalance,
    resolvedBy: user.id,
    resolvedAt: new Date(),
    notes:
      data.notes ||
      (remainingBalance === 0
        ? 'Pago confirmado y deuda saldada.'
        : `Abono confirmado. Saldo restante: ₡${remainingBalance}.`),
  });

  await Notification.update(
    { status: 'resolved' },
    {
      where: {
        referenceType: 'payment_reminder',
        referenceId: reminder.id,
        status: { [Op.in]: ['new', 'seen', 'postponed'] },
      },
    }
  );

  await logActivity({
    userId: user.id,
    action: 'REMINDER_PAID_CONFIRMED',
    entityType: 'payment_reminders',
    entityId: reminder.id,
    description: `Se confirmó pago desde recordatorio #${reminder.id} por ₡${data.amount}. Saldo restante: ₡${remainingBalance}.`,
    ipAddress,
  });

  return {
    reminder: await PaymentReminder.findByPk(reminder.id),
    ...paymentResult,
  };
}

async function confirmUnpaid(reminderId, data, user, ipAddress = null) {
  const reminder = await PaymentReminder.findByPk(reminderId, {
    include: [{ model: ServiceTransaction, as: 'transaction' }],
  });
  if (!reminder) {
    throw new AppError('Recordatorio no encontrado.', 404);
  }
  if (!reminder.transaction) {
    throw new AppError('Operación financiera asociada no encontrada.', 404);
  }

  const settings = await BusinessSetting.findOne({ attributes: ['reminderRepeatDays'] });
  const repeatDays = Number(settings?.reminderRepeatDays || 7);
  const today = getCostaRicaDateString();
  const nextDate = data.nextFollowupDate || addDaysToDateString(today, repeatDays);
  const currentBalance = roundMoney(reminder.transaction.balanceDue);

  await reminder.update({
    status: 'unpaid_kept',
    balanceSnapshot: currentBalance,
    nextFollowupDate: nextDate,
    resolvedBy: user.id,
    resolvedAt: new Date(),
    notes:
      data.notes ||
      `Confirmado como pendiente el ${today}. Próximo seguimiento: ${nextDate}.`,
  });

  await Notification.update(
    { status: 'resolved' },
    {
      where: {
        referenceType: 'payment_reminder',
        referenceId: reminder.id,
        status: { [Op.in]: ['new', 'seen'] },
      },
    }
  );

  await logActivity({
    userId: user.id,
    action: 'REMINDER_UNPAID_CONFIRMED',
    entityType: 'payment_reminders',
    entityId: reminder.id,
    description: `Se confirmó que la deuda de la operación #${reminder.transactionId} continúa pendiente (₡${currentBalance}). Próximo seguimiento: ${nextDate}.`,
    metadata: { nextFollowupDate: nextDate, currentBalance },
    ipAddress,
  });

  return PaymentReminder.findByPk(reminder.id);
}

async function postponeReminder(reminderId, data, user, ipAddress = null) {
  const reminder = await PaymentReminder.findByPk(reminderId);
  if (!reminder) {
    throw new AppError('Recordatorio no encontrado.', 404);
  }

  const today = getCostaRicaDateString();
  if (data.nextFollowupDate < today) {
    throw new AppError('La nueva fecha de recordatorio no puede ser anterior a hoy.', 400);
  }

  await reminder.update({
    status: 'postponed',
    nextFollowupDate: data.nextFollowupDate,
    resolvedBy: user.id,
    resolvedAt: new Date(),
    notes: data.notes || `Recordatorio pospuesto para el ${data.nextFollowupDate}.`,
  });

  await Notification.update(
    {
      status: 'postponed',
      postponedUntil: new Date(`${data.nextFollowupDate}T08:00:00-06:00`),
    },
    {
      where: {
        referenceType: 'payment_reminder',
        referenceId: reminder.id,
        status: { [Op.in]: ['new', 'seen'] },
      },
    }
  );

  await logActivity({
    userId: user.id,
    action: 'REMINDER_POSTPONED',
    entityType: 'payment_reminders',
    entityId: reminder.id,
    description: `Se pospuso el recordatorio #${reminder.id} para el ${data.nextFollowupDate}.`,
    ipAddress,
  });

  return PaymentReminder.findByPk(reminder.id);
}

module.exports = {
  listPendingWithFollowup,
  listReminders,
  getTransactionFollowupHistory,
  confirmPaid,
  confirmUnpaid,
  postponeReminder,
};
