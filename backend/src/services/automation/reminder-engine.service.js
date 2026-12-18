const { Op, QueryTypes } = require('sequelize');
const {
  sequelize,
  Appointment,
  BusinessSetting,
  Client,
  Expense,
  JobExecution,
  Notification,
  PaymentReminder,
  ServiceTransaction,
} = require('../../models');
const {
  addDaysToDateString,
  diffCalendarDays,
  formatCRC,
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
} = require('../../utils/date');
const { roundMoney } = require('../../utils/money');
const { buildPaymentFollowupMessage } = require('../messaging/whatsapp.provider');

const DEFAULT_PREFERENCES = {
  paymentReminders: true,
  upcomingAppointments: true,
  tomorrowAppointments: true,
  expenseAlerts: true,
};

let inProcessLock = false;

function computeDueAndNextOffsets(daysElapsed, reminderDays = [1, 3, 7], repeatDays = 7) {
  const sorted = [...new Set(reminderDays.map(Number).filter((n) => n >= 1))].sort(
    (a, b) => a - b
  );
  const steps = sorted.length > 0 ? sorted : [1, 3, 7];
  const repeat = Math.max(1, Number(repeatDays) || 7);
  const maxStep = steps[steps.length - 1];

  if (daysElapsed < steps[0]) {
    return { dueOffset: null, nextOffset: steps[0] };
  }

  let dueOffset = steps[0];
  for (const s of steps) {
    if (s <= daysElapsed) dueOffset = s;
  }

  if (daysElapsed >= maxStep + repeat) {
    const extraCycles = Math.floor((daysElapsed - maxStep) / repeat);
    dueOffset = maxStep + extraCycles * repeat;
  }

  let nextOffset = null;
  const nextInList = steps.find((s) => s > dueOffset);
  if (nextInList !== undefined) {
    nextOffset = nextInList;
  } else if (dueOffset < maxStep) {
    nextOffset = maxStep;
  } else {
    nextOffset = dueOffset + repeat;
  }

  return { dueOffset, nextOffset };
}

async function createNotificationSafe(payload) {
  if (payload.dedupKey) {
    const existing = await Notification.findOne({ where: { dedupKey: payload.dedupKey } });
    if (existing) return null;
  }
  try {
    return await Notification.create(payload);
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return null;
    }
    throw err;
  }
}

async function runAutomationCycle({ now = new Date(), trigger = 'cron' } = {}) {
  const runDate = getCostaRicaDateString(now);

  if (inProcessLock) {
    await JobExecution.create({
      jobName: 'reminder_engine',
      runDate,
      status: 'skipped_locked',
      startedAt: now,
      finishedAt: new Date(),
      metadata: { trigger, reason: 'in_process_lock' },
    });
    return { skipped: true, reason: 'in_process_lock', remindersCreated: 0, notificationsCreated: 0 };
  }

  inProcessLock = true;
  let lockConn = null;
  let execution = null;

  try {
    // Bloqueo distribuido en MySQL usando una conexión dedicada
    lockConn = await sequelize.connectionManager.getConnection();
    const [lockRows] = await lockConn.promise().query(
      "SELECT GET_LOCK('nurys_salon_reminder_engine', 0) AS acquired"
    );
    const acquired = Number(lockRows?.[0]?.acquired || 0) === 1;

    if (!acquired) {
      await JobExecution.create({
        jobName: 'reminder_engine',
        runDate,
        status: 'skipped_locked',
        startedAt: now,
        finishedAt: new Date(),
        metadata: { trigger, reason: 'mysql_lock' },
      });
      return { skipped: true, reason: 'mysql_lock', remindersCreated: 0, notificationsCreated: 0 };
    }

    execution = await JobExecution.create({
      jobName: 'reminder_engine',
      runDate,
      status: 'running',
      startedAt: now,
      metadata: { trigger, timezone: 'America/Costa_Rica' },
    });

    const settings = await BusinessSetting.findOne();
    const salonName = settings?.businessName || "Nury's Salon";
    const reminderDays = Array.isArray(settings?.reminderDays) ? settings.reminderDays : [1, 3, 7];
    const repeatDays = Number(settings?.reminderRepeatDays || 7);
    const prefs = { ...DEFAULT_PREFERENCES, ...(settings?.notificationPreferences || {}) };

    let remindersCreated = 0;
    let notificationsCreated = 0;

    // 1. Procesar transacciones con saldo pendiente real > 0
    const pendingTransactions = await ServiceTransaction.findAll({
      where: {
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
      include: [{ model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] }],
      order: [['serviceDate', 'ASC']],
    });

    for (const tx of pendingTransactions) {
      const balanceDue = roundMoney(tx.balanceDue);
      if (balanceDue <= 0) continue;

      const daysElapsed = diffCalendarDays(tx.serviceDate, runDate);
      if (daysElapsed < 1) continue;

      // Verificar si hay un recordatorio pospuesto cuya fecha aún no llega
      const activePostponed = await PaymentReminder.findOne({
        where: { transactionId: tx.id, status: 'postponed' },
        order: [['nextFollowupDate', 'DESC']],
      });

      if (activePostponed?.nextFollowupDate && activePostponed.nextFollowupDate > runDate) {
        continue;
      }

      if (activePostponed && (!activePostponed.nextFollowupDate || activePostponed.nextFollowupDate <= runDate)) {
        await activePostponed.update({ status: 'notified', executedAt: now });
        if (prefs.paymentReminders) {
          const notif = await createNotificationSafe({
            type: 'reminder_due',
            title: `Revisar pago de ${tx.client?.fullName || 'Clienta'}`,
            message: `Es momento de revisar el pago pospuesto de ${
              tx.client?.fullName || 'la clienta'
            }. Tiene un saldo pendiente de ${formatCRC(balanceDue)} desde hace ${daysElapsed} días. ¿Ya realizó el pago?`,
            referenceType: 'payment_reminder',
            referenceId: activePostponed.id,
            dedupKey: `notif:postponed:${activePostponed.id}:${runDate}`,
            status: 'new',
          });
          if (notif) notificationsCreated += 1;
        }
        continue;
      }

      const { dueOffset, nextOffset } = computeDueAndNextOffsets(
        daysElapsed,
        reminderDays,
        repeatDays
      );
      if (!dueOffset) continue;

      // Marcar como vencida si supera 7 días desde el servicio y seguía en pending
      if (daysElapsed >= 7 && tx.paymentStatus === 'pending') {
        await tx.update({ paymentStatus: 'overdue' });
      }

      const dedupKey = `tx:${tx.id}:day:${dueOffset}`;
      const existingReminder = await PaymentReminder.findOne({ where: { dedupKey } });
      if (existingReminder) {
        continue;
      }

      const clientName = tx.client?.fullName || 'Clienta';
      const scheduledDate = addDaysToDateString(tx.serviceDate, dueOffset);
      const nextFollowupDate = addDaysToDateString(tx.serviceDate, nextOffset);
      const suggestedMessage = buildPaymentFollowupMessage({
        clientName,
        businessName: salonName,
        balanceDue,
      });

      let createdReminder = null;
      try {
        createdReminder = await PaymentReminder.create({
          transactionId: tx.id,
          clientId: tx.clientId,
          scheduledDate,
          triggerDayOffset: dueOffset,
          dedupKey,
          balanceSnapshot: balanceDue,
          status: 'notified',
          nextFollowupDate,
          suggestedMessage,
          executedAt: now,
        });
        remindersCreated += 1;
      } catch (err) {
        if (err.name !== 'SequelizeUniqueConstraintError') throw err;
      }

      if (createdReminder && prefs.paymentReminders) {
        const notifType = daysElapsed >= 7 ? 'payment_overdue' : 'reminder_due';
        const notif = await createNotificationSafe({
          type: notifType,
          title: `Revisar pago de ${clientName}`,
          message: `Es momento de revisar el pago de ${clientName}. Tiene un saldo pendiente de ${formatCRC(
            balanceDue
          )} desde hace ${daysElapsed} ${daysElapsed === 1 ? 'día' : 'días'}. ¿Ya realizó el pago?`,
          referenceType: 'payment_reminder',
          referenceId: createdReminder.id,
          dedupKey: `notif:reminder:${createdReminder.id}`,
          status: 'new',
        });
        if (notif) notificationsCreated += 1;
      }
    }

    // 2. Notificaciones de citas de mañana y citas sin confirmar
    const tomorrow = getCostaRicaTomorrowDateString(now);
    if (prefs.tomorrowAppointments) {
      const tomorrowCount = await Appointment.count({
        where: {
          appointmentDate: tomorrow,
          status: { [Op.notIn]: ['cancelled', 'no_show'] },
        },
      });
      if (tomorrowCount > 0) {
        const notif = await createNotificationSafe({
          type: 'appointment_tomorrow',
          title: `Citas programadas para mañana (${tomorrow})`,
          message: `Tienes ${tomorrowCount} ${
            tomorrowCount === 1 ? 'cita programada' : 'citas programadas'
          } para mañana. Revisa la agenda para confirmar horarios y materiales.`,
          referenceType: 'appointment_summary',
          dedupKey: `notif:apt_tomorrow:${tomorrow}`,
          status: 'new',
        });
        if (notif) notificationsCreated += 1;
      }
    }

    if (prefs.upcomingAppointments) {
      const unconfirmed = await Appointment.findAll({
        where: {
          appointmentDate: { [Op.between]: [runDate, tomorrow] },
          status: 'scheduled',
        },
        include: [{ model: Client, as: 'client', attributes: ['fullName'] }],
        limit: 10,
      });

      for (const apt of unconfirmed) {
        const notif = await createNotificationSafe({
          type: 'appointment_upcoming',
          title: `Cita pendiente de confirmar: ${apt.client?.fullName || 'Clienta'}`,
          message: `La cita de ${apt.client?.fullName || 'la clienta'} el ${
            apt.appointmentDate
          } a las ${String(apt.startTime).slice(0, 5)} aún está pendiente de confirmación.`,
          referenceType: 'appointment',
          referenceId: apt.id,
          dedupKey: `notif:apt_unconfirmed:${apt.id}:${apt.appointmentDate}`,
          status: 'new',
        });
        if (notif) notificationsCreated += 1;
      }
    }

    // 3. Alertas de gastos pendientes con proveedores
    if (prefs.expenseAlerts) {
      const pendingExpenses = await Expense.findAll({
        where: { paymentStatus: { [Op.in]: ['pending', 'partial'] } },
        attributes: ['totalAmount', 'amountPaid'],
      });
      if (pendingExpenses.length > 0) {
        const pendingTotal = roundMoney(
          pendingExpenses.reduce(
            (acc, e) => acc + (Number(e.totalAmount) - Number(e.amountPaid)),
            0
          )
        );
        if (pendingTotal > 0) {
          const notif = await createNotificationSafe({
            type: 'expense_alert',
            title: 'Obligaciones pendientes con proveedores',
            message: `Tienes ${pendingExpenses.length} ${
              pendingExpenses.length === 1 ? 'compra pendiente' : 'compras pendientes'
            } por un saldo total de ${formatCRC(pendingTotal)}.`,
            referenceType: 'expenses',
            dedupKey: `notif:expense_alert:${runDate}`,
            status: 'new',
          });
          if (notif) notificationsCreated += 1;
        }
      }
    }

    await execution.update({
      status: 'completed',
      finishedAt: new Date(),
      remindersCreated,
      notificationsCreated,
    });

    return {
      skipped: false,
      runDate,
      remindersCreated,
      notificationsCreated,
      executionId: execution.id,
    };
  } catch (err) {
    if (execution) {
      await execution.update({
        status: 'failed',
        finishedAt: new Date(),
        errorMessage: String(err.message || 'Error desconocido').slice(0, 490),
      });
    }
    throw err;
  } finally {
    if (lockConn) {
      try {
        await lockConn.promise().query("SELECT RELEASE_LOCK('nurys_salon_reminder_engine')");
      } catch {
        // Ignorar error al liberar bloqueo
      }
      sequelize.connectionManager.releaseConnection(lockConn);
    }
    inProcessLock = false;
  }
}

module.exports = {
  DEFAULT_PREFERENCES,
  computeDueAndNextOffsets,
  runAutomationCycle,
};
