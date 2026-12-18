const { Op } = require('sequelize');
const {
  Appointment,
  AppointmentService,
  Client,
  Payment,
  ServiceTransaction,
  PaymentReminder,
  Notification,
  BusinessSetting,
} = require('../models');
const {
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
  getCostaRicaGreeting,
  formatCRC,
} = require('../utils/date');
const { roundMoney } = require('../utils/money');

function formatAppointmentCard(apt) {
  return {
    id: apt.id,
    clientId: apt.clientId,
    clientName: apt.client?.fullName || 'Clienta',
    clientPhone: apt.client?.phone || null,
    appointmentDate: apt.appointmentDate,
    startTime: String(apt.startTime).slice(0, 5),
    endTime: String(apt.endTime).slice(0, 5),
    status: apt.status,
    estimatedTotal: Number(apt.estimatedTotal || 0),
    services: (apt.appointmentServices || []).map((s) => s.serviceNameSnapshot),
    hasTransaction: Boolean(apt.transaction),
  };
}

async function getSummary(req, res, next) {
  try {
    const now = new Date();
    const today = getCostaRicaDateString(now);
    const tomorrow = getCostaRicaTomorrowDateString(now);
    const greeting = getCostaRicaGreeting(now);

    const todayStart = new Date(`${today}T00:00:00-06:00`);
    const todayEnd = new Date(`${today}T23:59:59-06:00`);

    const [
      settings,
      todayAppointments,
      upcomingAppointments,
      tomorrowCount,
      todayPaymentsSum,
      todayServicesCount,
      todayServicesSalesSum,
      pendingTransactions,
      pendingRemindersCount,
      unreadNotificationsCount,
    ] = await Promise.all([
      BusinessSetting.findOne(),
      Appointment.findAll({
        where: {
          appointmentDate: today,
          status: { [Op.notIn]: ['cancelled', 'no_show'] },
        },
        include: [
          { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
          {
            model: AppointmentService,
            as: 'appointmentServices',
            attributes: ['id', 'serviceNameSnapshot', 'unitPrice', 'durationMin'],
          },
          { model: ServiceTransaction, as: 'transaction', attributes: ['id'] },
        ],
        order: [['startTime', 'ASC']],
      }),
      Appointment.findAll({
        where: {
          appointmentDate: { [Op.gt]: today },
          status: { [Op.notIn]: ['cancelled', 'no_show', 'completed'] },
        },
        include: [
          { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
          {
            model: AppointmentService,
            as: 'appointmentServices',
            attributes: ['id', 'serviceNameSnapshot', 'unitPrice', 'durationMin'],
          },
          { model: ServiceTransaction, as: 'transaction', attributes: ['id'] },
        ],
        order: [
          ['appointmentDate', 'ASC'],
          ['startTime', 'ASC'],
        ],
        limit: 5,
      }),
      Appointment.count({
        where: {
          appointmentDate: tomorrow,
          status: { [Op.notIn]: ['cancelled', 'no_show'] },
        },
      }),
      Payment.sum('amount', {
        where: {
          paidAt: { [Op.between]: [todayStart, todayEnd] },
        },
      }),
      ServiceTransaction.count({
        where: { serviceDate: today },
      }),
      ServiceTransaction.sum('totalAmount', {
        where: { serviceDate: today },
      }),
      ServiceTransaction.findAll({
        where: {
          balanceDue: { [Op.gt]: 0 },
          paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
        },
        include: [{ model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] }],
        order: [['serviceDate', 'ASC']],
        limit: 5,
      }),
      PaymentReminder.count({
        where: {
          scheduledDate: { [Op.lte]: today },
          status: { [Op.in]: ['pending', 'notified'] },
        },
      }),
      Notification.count({
        where: { status: 'new' },
      }),
    ]);

    const [
      totalPendingReceivable,
      clientsWithDebtRows,
      dueRemindersList,
      upcomingRemindersCount,
    ] = await Promise.all([
      ServiceTransaction.sum('balanceDue', {
        where: {
          balanceDue: { [Op.gt]: 0 },
          paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
        },
      }),
      ServiceTransaction.findAll({
        where: {
          balanceDue: { [Op.gt]: 0 },
          paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
        },
        attributes: ['clientId'],
        group: ['clientId'],
      }),
      PaymentReminder.findAll({
        where: {
          scheduledDate: { [Op.lte]: today },
          status: { [Op.in]: ['pending', 'notified'] },
        },
        include: [
          { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
          {
            model: ServiceTransaction,
            as: 'transaction',
            attributes: ['id', 'serviceDate', 'totalAmount', 'balanceDue', 'paymentStatus'],
            where: { balanceDue: { [Op.gt]: 0 } },
          },
        ],
        order: [['scheduledDate', 'ASC']],
        limit: 5,
      }),
      PaymentReminder.count({
        where: {
          status: { [Op.in]: ['pending', 'postponed'] },
          nextFollowupDate: { [Op.gt]: today },
        },
      }),
    ]);

    const todayCollected = roundMoney(todayPaymentsSum || 0);
    const todayServicesSalesTotal = roundMoney(todayServicesSalesSum || 0);
    const totalPending = roundMoney(totalPendingReceivable || 0);
    const firstName = req.user.fullName.split(' ')[0];
    const salonName = settings?.businessName || "Nury's Salon";

    const summaryLines = [
      `${greeting} Bienvenida a ${salonName}, ${firstName}.`,
      todayAppointments.length > 0
        ? `Hoy tienes ${todayAppointments.length} ${
            todayAppointments.length === 1 ? 'cita programada' : 'citas programadas'
          }. La primera es a las ${String(todayAppointments[0].startTime).slice(0, 5)}.`
        : 'Hoy aún no tienes citas programadas en la agenda.',
      totalPending > 0
        ? `Tienes ${formatCRC(totalPending)} pendientes de cobro${
            pendingRemindersCount > 0
              ? ` y ${pendingRemindersCount} ${
                  pendingRemindersCount === 1
                    ? 'recordatorio que requiere atención'
                    : 'recordatorios que requieren atención'
                }.`
              : '.'
          }`
        : 'No tienes saldos pendientes de cobro en este momento.',
      `Para mañana hay ${tomorrowCount} ${
        tomorrowCount === 1 ? 'cita programada' : 'citas programadas'
      }.`,
    ];

    res.json({
      ok: true,
      date: today,
      timezone: 'America/Costa_Rica',
      greeting,
      businessName: salonName,
      aiSummary: {
        provider: 'backend-summary',
        text: summaryLines.join(' '),
      },
      metrics: {
        todayAppointmentsCount: todayAppointments.length,
        tomorrowAppointmentsCount: tomorrowCount,
        todayIncomeCollected: todayCollected,
        todayServicesCount,
        todayServicesSalesTotal,
        pendingReceivablesTotal: totalPending,
        clientsWithDebtCount: clientsWithDebtRows.length,
        pendingRemindersCount,
        upcomingRemindersCount,
        unreadNotificationsCount,
      },
      dueReminders: dueRemindersList.map((r) => ({
        id: r.id,
        transactionId: r.transactionId,
        clientName: r.client?.fullName || 'Clienta',
        scheduledDate: r.scheduledDate,
        triggerDayOffset: r.triggerDayOffset,
        balanceDue: Number(r.transaction?.balanceDue || r.balanceSnapshot || 0),
        status: r.status,
      })),
      todayAppointments: todayAppointments.map(formatAppointmentCard),
      upcomingAppointments: upcomingAppointments.map(formatAppointmentCard),
      pendingPayments: pendingTransactions.map((tx) => ({
        id: tx.id,
        clientId: tx.clientId,
        clientName: tx.client?.fullName || 'Clienta',
        clientPhone: tx.client?.phone || null,
        serviceDate: tx.serviceDate,
        totalAmount: Number(tx.totalAmount),
        amountPaid: Number(tx.amountPaid),
        balanceDue: Number(tx.balanceDue),
        paymentStatus: tx.paymentStatus,
      })),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getSummary };
