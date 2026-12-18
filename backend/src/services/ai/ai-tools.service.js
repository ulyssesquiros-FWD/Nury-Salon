const { Op, fn, col } = require('sequelize');
const {
  Appointment,
  AppointmentService,
  Client,
  Expense,
  Payment,
  PaymentReminder,
  ServiceTransaction,
  ServiceTransactionItem,
  Supplier,
} = require('../../models');
const financeService = require('../finance.service');
const { AppError } = require('../../middleware/error.middleware');
const {
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
  addDaysToDateString,
  getPeriodRange,
} = require('../../utils/date');
const { roundMoney, subtractMoney } = require('../../utils/money');

const ALLOWED_TOOLS = new Set([
  'get_today_schedule',
  'get_tomorrow_schedule',
  'get_appointments_by_period',
  'get_income_summary',
  'get_pending_payments',
  'get_payment_history',
  'get_expense_summary',
  'get_pending_suppliers',
  'get_top_services',
  'get_frequent_clients',
  'get_schedule_availability',
]);

/**
 * Minimiza el nombre de la clienta para no exponer datos personales completos al proveedor externo.
 * Ejemplo: "María Rodríguez" -> "María R."
 */
function minimizeName(fullName) {
  const parts = String(fullName || 'Clienta').trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Clienta';
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

async function getScheduleForDate(dateStr) {
  const appointments = await Appointment.findAll({
    where: {
      appointmentDate: dateStr,
      status: { [Op.notIn]: ['cancelled', 'no_show'] },
    },
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName'] },
      {
        model: AppointmentService,
        as: 'appointmentServices',
        attributes: ['serviceNameSnapshot', 'unitPrice', 'durationMin'],
      },
      { model: ServiceTransaction, as: 'transaction', attributes: ['id'] },
    ],
    order: [['startTime', 'ASC']],
    limit: 25,
  });

  return {
    date: dateStr,
    count: appointments.length,
    appointments: appointments.map((apt) => ({
      client: minimizeName(apt.client?.fullName),
      startTime: String(apt.startTime).slice(0, 5),
      endTime: String(apt.endTime).slice(0, 5),
      status: apt.status,
      estimatedTotal: roundMoney(apt.estimatedTotal),
      services: (apt.appointmentServices || []).map((s) => s.serviceNameSnapshot),
      billed: Boolean(apt.transaction),
    })),
  };
}

async function getAppointmentsByPeriod({ period = 'week', startDate, endDate } = {}) {
  const range = getPeriodRange(period, startDate, endDate);
  const appointments = await Appointment.findAll({
    where: {
      appointmentDate: { [Op.between]: [range.startDate, range.endDate] },
      status: { [Op.notIn]: ['cancelled', 'no_show'] },
    },
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName'] },
      {
        model: AppointmentService,
        as: 'appointmentServices',
        attributes: ['serviceNameSnapshot'],
      },
    ],
    order: [
      ['appointmentDate', 'ASC'],
      ['startTime', 'ASC'],
    ],
    limit: 30,
  });

  return {
    period: range,
    count: appointments.length,
    appointments: appointments.map((apt) => ({
      date: apt.appointmentDate,
      startTime: String(apt.startTime).slice(0, 5),
      endTime: String(apt.endTime).slice(0, 5),
      client: minimizeName(apt.client?.fullName),
      status: apt.status,
      services: (apt.appointmentServices || []).map((s) => s.serviceNameSnapshot),
    })),
  };
}

async function getIncomeSummary({ period = 'month', startDate, endDate } = {}) {
  const report = await financeService.getFinancialReport({ period, startDate, endDate });
  return {
    period: report.period,
    salesTotal: report.indicators.salesTotal,
    cashReceived: report.indicators.cashReceived,
    accountsReceivablePeriod: report.indicators.accountsReceivablePeriod,
    accountsReceivableGlobal: report.indicators.accountsReceivableGlobal,
    servicesCount: report.indicators.servicesCount,
    byPaymentMethod: report.charts.incomeByPaymentMethod,
  };
}

async function getPendingPayments() {
  const today = getCostaRicaDateString();
  const [pendingTx, pendingReminders] = await Promise.all([
    ServiceTransaction.findAll({
      where: {
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
      include: [
        { model: Client, as: 'client', attributes: ['id', 'fullName'] },
        {
          model: ServiceTransactionItem,
          as: 'items',
          attributes: ['serviceNameSnapshot'],
        },
      ],
      order: [['serviceDate', 'ASC']],
      limit: 15,
    }),
    PaymentReminder.findAll({
      where: {
        scheduledDate: { [Op.lte]: today },
        status: { [Op.in]: ['pending', 'notified'] },
      },
      include: [{ model: Client, as: 'client', attributes: ['id', 'fullName'] }],
      order: [['triggerDayOffset', 'DESC']],
      limit: 15,
    }),
  ]);

  const totalPending = roundMoney(
    pendingTx.reduce((acc, tx) => acc + Number(tx.balanceDue || 0), 0)
  );

  return {
    count: pendingTx.length,
    totalPending,
    pendingRemindersCount: pendingReminders.length,
    dueReminders: pendingReminders.map((r) => ({
      client: minimizeName(r.client?.fullName),
      daysSinceService: r.triggerDayOffset,
      balanceDue: roundMoney(r.balanceSnapshot || 0),
      scheduledDate: r.scheduledDate,
    })),
    items: pendingTx.map((tx) => ({
      client: minimizeName(tx.client?.fullName),
      serviceDate: tx.serviceDate,
      services: (tx.items || []).map((i) => i.serviceNameSnapshot),
      totalAmount: roundMoney(tx.totalAmount),
      amountPaid: roundMoney(tx.amountPaid),
      balanceDue: roundMoney(tx.balanceDue),
      status: tx.paymentStatus,
    })),
  };
}

async function getPaymentHistory({ period = 'month', startDate, endDate } = {}) {
  const range = getPeriodRange(period, startDate, endDate);
  const startDt = new Date(`${range.startDate}T00:00:00-06:00`);
  const endDt = new Date(`${range.endDate}T23:59:59-06:00`);

  const payments = await Payment.findAll({
    where: { paidAt: { [Op.between]: [startDt, endDt] } },
    include: [{ model: Client, as: 'client', attributes: ['id', 'fullName'] }],
    order: [['paidAt', 'DESC']],
    limit: 20,
  });

  return {
    period: range,
    count: payments.length,
    totalCollected: roundMoney(payments.reduce((acc, p) => acc + Number(p.amount || 0), 0)),
    payments: payments.map((p) => ({
      date: getCostaRicaDateString(new Date(p.paidAt)),
      client: minimizeName(p.client?.fullName),
      amount: roundMoney(p.amount),
      method: p.paymentMethod,
    })),
  };
}

async function getExpenseSummary({ period = 'month', startDate, endDate } = {}) {
  const report = await financeService.getFinancialReport({ period, startDate, endDate });
  return {
    period: report.period,
    expensesRegistered: report.indicators.expensesRegistered,
    expensesPaid: report.indicators.expensesPaid,
    supplierObligations: report.indicators.supplierObligations,
    expensesCount: report.indicators.expensesCount,
    byCategory: report.charts.expensesByCategory,
    recentExpenses: report.reports.expenses.items.slice(0, 8).map((e) => ({
      date: e.purchaseDate,
      description: e.description,
      category: e.categoryLabel,
      totalAmount: e.totalAmount,
      paymentStatus: e.paymentStatus,
    })),
  };
}

async function getPendingSuppliers() {
  const pending = await Expense.findAll({
    where: { paymentStatus: { [Op.in]: ['pending', 'partial'] } },
    include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'name'] }],
    order: [['purchaseDate', 'ASC']],
    limit: 15,
  });

  const items = pending.map((e) => ({
    purchaseDate: e.purchaseDate,
    description: e.description,
    supplier: e.supplier?.name || 'Sin proveedor',
    totalAmount: roundMoney(e.totalAmount),
    amountPaid: roundMoney(e.amountPaid),
    pendingAmount: subtractMoney(e.totalAmount, e.amountPaid),
  }));

  return {
    count: items.length,
    totalPending: roundMoney(items.reduce((acc, i) => acc + i.pendingAmount, 0)),
    items,
  };
}

async function getTopServices({ period = 'month', startDate, endDate } = {}) {
  const range = getPeriodRange(period, startDate, endDate);
  const rows = await ServiceTransactionItem.findAll({
    attributes: [
      'serviceNameSnapshot',
      [fn('SUM', col('quantity')), 'totalQty'],
      [fn('SUM', col('line_total')), 'totalRevenue'],
    ],
    include: [
      {
        model: ServiceTransaction,
        as: 'transaction',
        attributes: [],
        where: {
          serviceDate: { [Op.between]: [range.startDate, range.endDate] },
        },
      },
    ],
    group: ['serviceNameSnapshot'],
    order: [[fn('SUM', col('line_total')), 'DESC']],
    limit: 8,
    raw: true,
  });

  return {
    period: range,
    services: rows.map((r) => ({
      name: r.serviceNameSnapshot,
      count: Number(r.totalQty || 0),
      revenue: roundMoney(r.totalRevenue || 0),
    })),
  };
}

async function getFrequentClients() {
  const rows = await ServiceTransaction.findAll({
    attributes: [
      'clientId',
      [fn('COUNT', col('ServiceTransaction.id')), 'visits'],
      [fn('SUM', col('total_amount')), 'totalSpent'],
    ],
    include: [{ model: Client, as: 'client', attributes: ['fullName'] }],
    group: ['clientId', 'client.id', 'client.full_name'],
    order: [[fn('COUNT', col('ServiceTransaction.id')), 'DESC']],
    limit: 8,
    raw: true,
  });

  return {
    clients: rows.map((r) => ({
      client: minimizeName(r['client.fullName']),
      visits: Number(r.visits || 0),
      totalSpent: roundMoney(r.totalSpent || 0),
    })),
  };
}

async function getScheduleAvailability({ days = 5 } = {}) {
  const safeDays = Math.min(14, Math.max(1, Number(days) || 5));
  const today = getCostaRicaDateString();
  const endDate = addDaysToDateString(today, safeDays - 1);

  const appointments = await Appointment.findAll({
    where: {
      appointmentDate: { [Op.between]: [today, endDate] },
      status: { [Op.notIn]: ['cancelled', 'no_show'] },
    },
    attributes: ['appointmentDate', 'startTime', 'endTime'],
    order: [
      ['appointmentDate', 'ASC'],
      ['startTime', 'ASC'],
    ],
  });

  const byDay = new Map();
  for (let i = 0; i < safeDays; i++) {
    byDay.set(addDaysToDateString(today, i), []);
  }
  for (const apt of appointments) {
    if (byDay.has(apt.appointmentDate)) {
      byDay.get(apt.appointmentDate).push({
        start: String(apt.startTime).slice(0, 5),
        end: String(apt.endTime).slice(0, 5),
      });
    }
  }

  const daysSummary = Array.from(byDay.entries()).map(([date, busySlots]) => ({
    date,
    appointmentsCount: busySlots.length,
    busySlots,
    availabilityLevel:
      busySlots.length === 0 ? 'libre' : busySlots.length <= 3 ? 'disponibilidad alta' : 'agenda ocupada',
  }));

  return {
    startDate: today,
    endDate,
    days: daysSummary,
  };
}

async function executeTool(toolName, args = {}) {
  if (!ALLOWED_TOOLS.has(toolName)) {
    throw new AppError(
      `Herramienta de IA no autorizada: "${toolName}". Solo se permiten consultas de lectura autorizadas.`,
      403
    );
  }

  switch (toolName) {
    case 'get_today_schedule':
      return getScheduleForDate(getCostaRicaDateString());
    case 'get_tomorrow_schedule':
      return getScheduleForDate(getCostaRicaTomorrowDateString());
    case 'get_appointments_by_period':
      return getAppointmentsByPeriod(args);
    case 'get_income_summary':
      return getIncomeSummary(args);
    case 'get_pending_payments':
      return getPendingPayments();
    case 'get_payment_history':
      return getPaymentHistory(args);
    case 'get_expense_summary':
      return getExpenseSummary(args);
    case 'get_pending_suppliers':
      return getPendingSuppliers();
    case 'get_top_services':
      return getTopServices(args);
    case 'get_frequent_clients':
      return getFrequentClients();
    case 'get_schedule_availability':
      return getScheduleAvailability(args);
    default:
      throw new AppError('Herramienta no soportada.', 403);
  }
}

module.exports = {
  ALLOWED_TOOLS,
  minimizeName,
  executeTool,
};
