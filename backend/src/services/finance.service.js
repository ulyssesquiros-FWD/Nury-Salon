const { Op } = require('sequelize');
const {
  Client,
  Expense,
  ExpenseItem,
  Payment,
  ServiceTransaction,
  ServiceTransactionItem,
  Supplier,
  BusinessSetting,
} = require('../models');
const { getCostaRicaDateString, getPeriodRange } = require('../utils/date');
const { roundMoney, addMoney, subtractMoney } = require('../utils/money');

const EXPENSE_CATEGORY_LABELS = {
  hair_products: 'Productos para cabello',
  dyes_color: 'Tintes y coloración',
  treatments: 'Tratamientos',
  nail_products: 'Productos para uñas',
  disposables: 'Materiales desechables',
  tools: 'Herramientas',
  other: 'Otros gastos',
};

const PAYMENT_METHOD_LABELS = {
  cash: 'Efectivo',
  sinpe_movil: 'SINPE Móvil',
  bank_transfer: 'Transferencia bancaria',
  card: 'Tarjeta',
  other: 'Otro',
};

async function getFinancialReport({ period = 'month', startDate, endDate }) {
  const range = getPeriodRange(period, startDate, endDate);
  const startDt = new Date(`${range.startDate}T00:00:00-06:00`);
  const endDt = new Date(`${range.endDate}T23:59:59-06:00`);

  const [settings, transactions, payments, expenses, allPendingBalance] = await Promise.all([
    BusinessSetting.findOne(),
    ServiceTransaction.findAll({
      where: {
        serviceDate: { [Op.between]: [range.startDate, range.endDate] },
      },
      include: [
        { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
        { model: ServiceTransactionItem, as: 'items' },
      ],
      order: [
        ['serviceDate', 'DESC'],
        ['id', 'DESC'],
      ],
    }),
    Payment.findAll({
      where: {
        paidAt: { [Op.between]: [startDt, endDt] },
      },
      include: [{ model: Client, as: 'client', attributes: ['id', 'fullName'] }],
      order: [['paidAt', 'DESC']],
    }),
    Expense.findAll({
      where: {
        purchaseDate: { [Op.between]: [range.startDate, range.endDate] },
      },
      include: [
        { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
        { model: ExpenseItem, as: 'items' },
      ],
      order: [
        ['purchaseDate', 'DESC'],
        ['id', 'DESC'],
      ],
    }),
    ServiceTransaction.sum('balanceDue', {
      where: {
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
    }),
  ]);

  const salesTotal = transactions.reduce((acc, tx) => addMoney(acc, tx.totalAmount), 0);
  const accountsReceivablePeriod = transactions.reduce(
    (acc, tx) => addMoney(acc, tx.balanceDue),
    0
  );
  const partialTransactionsCount = transactions.filter(
    (tx) => tx.paymentStatus === 'partial'
  ).length;
  const pendingTransactionsCount = transactions.filter(
    (tx) => Number(tx.balanceDue) > 0
  ).length;

  const cashReceived = payments.reduce((acc, p) => addMoney(acc, p.amount), 0);

  const expensesRegistered = expenses.reduce((acc, e) => addMoney(acc, e.totalAmount), 0);
  const expensesPaid = expenses.reduce((acc, e) => addMoney(acc, e.amountPaid), 0);
  const supplierObligations = subtractMoney(expensesRegistered, expensesPaid);

  const netCashFlow = subtractMoney(cashReceived, expensesPaid);
  const estimatedOperatingResult = subtractMoney(salesTotal, expensesRegistered);

  // Agrupación por método de pago (dinero efectivamente recibido)
  const methodMap = new Map();
  for (const p of payments) {
    const key = p.paymentMethod;
    methodMap.set(key, addMoney(methodMap.get(key) || 0, p.amount));
  }
  const incomeByPaymentMethod = Array.from(methodMap.entries()).map(([method, total]) => ({
    method,
    label: PAYMENT_METHOD_LABELS[method] || method,
    total: roundMoney(total),
  }));

  // Agrupación de gastos por categoría
  const categoryMap = new Map();
  for (const e of expenses) {
    const key = e.category;
    categoryMap.set(key, addMoney(categoryMap.get(key) || 0, e.totalAmount));
  }
  const expensesByCategory = Array.from(categoryMap.entries()).map(([category, total]) => ({
    category,
    label: EXPENSE_CATEGORY_LABELS[category] || category,
    total: roundMoney(total),
  }));

  // Agrupación de gastos por proveedor
  const supplierMap = new Map();
  for (const e of expenses) {
    const supName = e.supplier?.name || 'Sin proveedor asignado';
    const current = supplierMap.get(supName) || { total: 0, paid: 0, count: 0 };
    supplierMap.set(supName, {
      total: addMoney(current.total, e.totalAmount),
      paid: addMoney(current.paid, e.amountPaid),
      count: current.count + 1,
    });
  }
  const expensesBySupplier = Array.from(supplierMap.entries()).map(([supplierName, vals]) => ({
    supplierName,
    count: vals.count,
    total: roundMoney(vals.total),
    paid: roundMoney(vals.paid),
    pending: subtractMoney(vals.total, vals.paid),
  }));

  // Serie diaria para gráfico limpio (cobros vs gastos pagados)
  const dailyMap = new Map();
  const ensureDay = (dateKey) => {
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, { date: dateKey, cashReceived: 0, expensesPaid: 0, salesTotal: 0 });
    }
    return dailyMap.get(dateKey);
  };

  for (const tx of transactions) {
    const entry = ensureDay(tx.serviceDate);
    entry.salesTotal = addMoney(entry.salesTotal, tx.totalAmount);
  }
  for (const p of payments) {
    const dayKey = getCostaRicaDateString(new Date(p.paidAt));
    const entry = ensureDay(dayKey);
    entry.cashReceived = addMoney(entry.cashReceived, p.amount);
  }
  for (const e of expenses) {
    const entry = ensureDay(e.purchaseDate);
    entry.expensesPaid = addMoney(entry.expensesPaid, e.amountPaid);
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    businessName: settings?.businessName || "Nury's Salon",
    currency: 'CRC',
    timezone: 'America/Costa_Rica',
    generatedAt: new Date().toISOString(),
    period: range,
    disclaimer:
      'El flujo neto de caja refleja dinero real cobrado menos gastos pagados. El resultado operativo estimado es un indicador de gestión interna y no constituye utilidad contable ni declaración fiscal.',
    indicators: {
      salesTotal: roundMoney(salesTotal),
      cashReceived: roundMoney(cashReceived),
      accountsReceivablePeriod: roundMoney(accountsReceivablePeriod),
      accountsReceivableGlobal: roundMoney(allPendingBalance || 0),
      expensesRegistered: roundMoney(expensesRegistered),
      expensesPaid: roundMoney(expensesPaid),
      supplierObligations: roundMoney(supplierObligations),
      netCashFlow: roundMoney(netCashFlow),
      estimatedOperatingResult: roundMoney(estimatedOperatingResult),
      servicesCount: transactions.length,
      partialTransactionsCount,
      pendingTransactionsCount,
      expensesCount: expenses.length,
    },
    charts: {
      dailySeries,
      expensesByCategory,
      incomeByPaymentMethod,
    },
    reports: {
      income: {
        transactions: transactions.map((tx) => ({
          id: tx.id,
          serviceDate: tx.serviceDate,
          clientName: tx.client?.fullName || 'Clienta',
          services: (tx.items || []).map((i) => i.serviceNameSnapshot).join(', '),
          totalAmount: roundMoney(tx.totalAmount),
          amountPaid: roundMoney(tx.amountPaid),
          balanceDue: roundMoney(tx.balanceDue),
          paymentStatus: tx.paymentStatus,
        })),
        payments: payments.map((p) => ({
          id: p.id,
          paidAt: getCostaRicaDateString(new Date(p.paidAt)),
          clientName: p.client?.fullName || 'Clienta',
          paymentMethod: p.paymentMethod,
          paymentMethodLabel: PAYMENT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod,
          amount: roundMoney(p.amount),
        })),
        byPaymentMethod: incomeByPaymentMethod,
      },
      expenses: {
        items: expenses.map((e) => ({
          id: e.id,
          purchaseDate: e.purchaseDate,
          description: e.description,
          category: e.category,
          categoryLabel: EXPENSE_CATEGORY_LABELS[e.category] || e.category,
          supplierName: e.supplier?.name || 'Sin proveedor',
          paymentMethod: e.paymentMethod,
          paymentMethodLabel: PAYMENT_METHOD_LABELS[e.paymentMethod] || e.paymentMethod,
          paymentStatus: e.paymentStatus,
          totalAmount: roundMoney(e.totalAmount),
          amountPaid: roundMoney(e.amountPaid),
          pendingAmount: subtractMoney(e.totalAmount, e.amountPaid),
          products: (e.items || []).map((it) => ({
            productName: it.productName,
            quantity: Number(it.quantity),
            unit: it.unit,
            unitPrice: roundMoney(it.unitPrice),
            lineTotal: roundMoney(it.lineTotal),
          })),
        })),
        byCategory: expensesByCategory,
        bySupplier: expensesBySupplier,
      },
    },
  };
}

module.exports = {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  getFinancialReport,
};
