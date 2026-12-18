const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const { sequelize, Expense, ExpenseItem, Supplier } = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { getCostaRicaDateString } = require('../utils/date');
const { roundMoney, addMoney, multiplyMoney, subtractMoney } = require('../utils/money');

function parseDateOrNow(dateStr) {
  if (!dateStr) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr))) {
    return new Date(`${dateStr}T12:00:00-06:00`);
  }
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function resolveAmountsAndItems(data, defaultCategory) {
  const rawItems = data.items || [];
  let computedItems = [];
  let totalAmount = roundMoney(data.totalAmount || 0);

  if (rawItems.length > 0) {
    computedItems = rawItems.map((item) => {
      const qty = roundMoney(item.quantity);
      const unitPrice = roundMoney(item.unitPrice);
      const lineTotal = multiplyMoney(unitPrice, qty);
      return {
        productName: item.productName,
        category: item.category || defaultCategory,
        description: item.description ?? null,
        quantity: qty,
        unit: item.unit || 'unidad',
        unitPrice,
        lineTotal,
      };
    });
    totalAmount = computedItems.reduce((acc, item) => addMoney(acc, item.lineTotal), 0);
  }

  if (totalAmount <= 0) {
    throw new AppError('El monto total del gasto debe ser mayor a cero.', 400);
  }

  const requestedStatus = data.paymentStatus || 'paid';
  let amountPaid = 0;
  let paymentStatus = requestedStatus;

  if (requestedStatus === 'paid') {
    amountPaid = totalAmount;
  } else if (requestedStatus === 'pending') {
    amountPaid = 0;
  } else {
    amountPaid = roundMoney(data.amountPaid || 0);
    if (amountPaid <= 0 || amountPaid >= totalAmount) {
      paymentStatus = amountPaid >= totalAmount ? 'paid' : 'pending';
      amountPaid = amountPaid >= totalAmount ? totalAmount : 0;
    }
  }

  return { computedItems, totalAmount, amountPaid, paymentStatus };
}

async function listExpenses({
  startDate,
  endDate,
  category,
  supplierId,
  paymentStatus,
  search = '',
  page = 1,
  limit = 25,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (startDate && endDate) {
    where.purchaseDate = { [Op.between]: [startDate, endDate] };
  } else if (startDate) {
    where.purchaseDate = { [Op.gte]: startDate };
  } else if (endDate) {
    where.purchaseDate = { [Op.lte]: endDate };
  }

  if (category) where.category = category;
  if (supplierId) where.supplierId = Number(supplierId);
  if (paymentStatus) where.paymentStatus = paymentStatus;
  if (String(search || '').trim()) {
    where.description = { [Op.like]: `%${String(search).trim()}%` };
  }

  const [{ rows, count }, allFiltered] = await Promise.all([
    Expense.findAndCountAll({
      where,
      include: [
        { model: Supplier, as: 'supplier', attributes: ['id', 'name', 'phone'] },
        { model: ExpenseItem, as: 'items' },
      ],
      distinct: true,
      order: [
        ['purchaseDate', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
      offset,
    }),
    Expense.findAll({
      where,
      attributes: ['totalAmount', 'amountPaid'],
    }),
  ]);

  const summary = allFiltered.reduce(
    (acc, exp) => {
      const reg = addMoney(acc.totalRegistered, exp.totalAmount);
      const paid = addMoney(acc.totalPaid, exp.amountPaid);
      return {
        totalRegistered: reg,
        totalPaid: paid,
        totalPending: subtractMoney(reg, paid),
      };
    },
    { totalRegistered: 0, totalPaid: 0, totalPending: 0 }
  );

  return {
    items: rows,
    summary,
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(count / safeLimit) || 1,
    },
  };
}

async function getExpenseById(id) {
  const expense = await Expense.findByPk(id, {
    include: [
      { model: Supplier, as: 'supplier', attributes: ['id', 'name', 'phone'] },
      { model: ExpenseItem, as: 'items' },
    ],
  });
  if (!expense) {
    throw new AppError('Gasto no encontrado.', 404);
  }
  return expense;
}

async function createExpense(data, userId, ipAddress = null) {
  const purchaseDate = data.purchaseDate || getCostaRicaDateString();

  const createdId = await sequelize.transaction(async (t) => {
    if (data.supplierId) {
      const supplier = await Supplier.findByPk(data.supplierId, { transaction: t });
      if (!supplier) {
        throw new AppError('El proveedor seleccionado no existe.', 404);
      }
    }

    const { computedItems, totalAmount, amountPaid, paymentStatus } =
      resolveAmountsAndItems(data, data.category);

    // Evitar duplicación accidental del mismo gasto en la misma fecha
    const duplicate = await Expense.findOne({
      where: {
        purchaseDate,
        description: data.description,
        totalAmount,
        supplierId: data.supplierId || null,
      },
      transaction: t,
    });
    if (duplicate) {
      throw new AppError(
        'Ya existe un gasto idéntico registrado en esa fecha por el mismo monto.',
        409
      );
    }

    const expense = await Expense.create(
      {
        supplierId: data.supplierId || null,
        category: data.category,
        description: data.description,
        totalAmount,
        amountPaid,
        paymentStatus,
        paidAt: paymentStatus !== 'pending' ? parseDateOrNow(purchaseDate) : null,
        purchaseDate,
        paymentMethod: data.paymentMethod,
        notes: data.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
      { transaction: t }
    );

    if (computedItems.length > 0) {
      await ExpenseItem.bulkCreate(
        computedItems.map((item) => ({ ...item, expenseId: expense.id })),
        { transaction: t }
      );
    }

    await logActivity({
      userId,
      action: 'EXPENSE_CREATED',
      entityType: 'expenses',
      entityId: expense.id,
      description: `Se registró el gasto "${expense.description}" por ₡${totalAmount} (${paymentStatus}).`,
      metadata: {
        totalAmount,
        amountPaid,
        paymentStatus,
        itemsCount: computedItems.length,
      },
      ipAddress,
      transaction: t,
    });

    return expense.id;
  });

  return getExpenseById(createdId);
}

async function updateExpense(id, data, userId, ipAddress = null) {
  await sequelize.transaction(async (t) => {
    const expense = await Expense.findByPk(id, {
      include: [{ model: ExpenseItem, as: 'items' }],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!expense) {
      throw new AppError('Gasto no encontrado.', 404);
    }

    if (data.supplierId) {
      const supplier = await Supplier.findByPk(data.supplierId, { transaction: t });
      if (!supplier) {
        throw new AppError('El proveedor seleccionado no existe.', 404);
      }
    }

    const nextCategory = data.category || expense.category;
    const hasNewItems = Array.isArray(data.items) && data.items.length > 0;
    const mergedForCalc = {
      items: hasNewItems ? data.items : [],
      totalAmount:
        data.totalAmount !== undefined
          ? data.totalAmount
          : hasNewItems
          ? undefined
          : expense.totalAmount,
      paymentStatus: data.paymentStatus || expense.paymentStatus,
      amountPaid: data.amountPaid !== undefined ? data.amountPaid : expense.amountPaid,
    };

    const { computedItems, totalAmount, amountPaid, paymentStatus } =
      resolveAmountsAndItems(mergedForCalc, nextCategory);

    const nextPurchaseDate = data.purchaseDate || expense.purchaseDate;

    await expense.update(
      {
        supplierId: data.supplierId !== undefined ? data.supplierId : expense.supplierId,
        category: nextCategory,
        description: data.description ?? expense.description,
        totalAmount,
        amountPaid,
        paymentStatus,
        paidAt:
          paymentStatus === 'pending'
            ? null
            : expense.paidAt || parseDateOrNow(nextPurchaseDate),
        purchaseDate: nextPurchaseDate,
        paymentMethod: data.paymentMethod ?? expense.paymentMethod,
        notes: data.notes !== undefined ? data.notes : expense.notes,
        updatedBy: userId,
      },
      { transaction: t }
    );

    if (hasNewItems) {
      await ExpenseItem.destroy({ where: { expenseId: expense.id }, transaction: t });
      await ExpenseItem.bulkCreate(
        computedItems.map((item) => ({ ...item, expenseId: expense.id })),
        { transaction: t }
      );
    }

    await logActivity({
      userId,
      action: 'EXPENSE_UPDATED',
      entityType: 'expenses',
      entityId: expense.id,
      description: `Se actualizó el gasto "${expense.description}" (₡${totalAmount}).`,
      ipAddress,
      transaction: t,
    });
  });

  return getExpenseById(id);
}

async function payExpense(id, data, userId, ipAddress = null) {
  await sequelize.transaction(async (t) => {
    const expense = await Expense.findByPk(id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!expense) {
      throw new AppError('Gasto no encontrado.', 404);
    }

    const total = roundMoney(expense.totalAmount);
    const currentPaid = roundMoney(expense.amountPaid);
    const pending = subtractMoney(total, currentPaid);

    if (pending <= 0) {
      throw new AppError('Este gasto ya está pagado por completo.', 400);
    }

    const payAmount = data.amount !== undefined ? roundMoney(data.amount) : pending;
    if (payAmount > pending) {
      throw new AppError(
        `El monto (₡${payAmount}) no puede superar el saldo pendiente del gasto (₡${pending}).`,
        400
      );
    }

    const nextPaid = addMoney(currentPaid, payAmount);
    const nextStatus = nextPaid >= total ? 'paid' : 'partial';

    await expense.update(
      {
        amountPaid: nextPaid,
        paymentStatus: nextStatus,
        paymentMethod: data.paymentMethod || expense.paymentMethod,
        paidAt: parseDateOrNow(data.paidAt),
        notes: data.notes ? [expense.notes, data.notes].filter(Boolean).join(' | ') : expense.notes,
        updatedBy: userId,
      },
      { transaction: t }
    );

    await logActivity({
      userId,
      action: 'EXPENSE_PAID',
      entityType: 'expenses',
      entityId: expense.id,
      description: `Se confirmó pago de ₡${payAmount} al gasto "${expense.description}". Estado: ${nextStatus}.`,
      ipAddress,
      transaction: t,
    });
  });

  return getExpenseById(id);
}

async function attachReceipt(id, file, userId, ipAddress = null) {
  const expense = await Expense.findByPk(id);
  if (!expense) {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    throw new AppError('Gasto no encontrado.', 404);
  }

  // Guardar ruta relativa segura (solo nombre de archivo)
  const safeFilename = path.basename(file.filename);
  await expense.update({
    receiptUrl: safeFilename,
    updatedBy: userId,
  });

  await logActivity({
    userId,
    action: 'EXPENSE_RECEIPT_UPLOADED',
    entityType: 'expenses',
    entityId: expense.id,
    description: `Se adjuntó comprobante al gasto #${expense.id}.`,
    ipAddress,
  });

  return getExpenseById(id);
}

async function softDeleteExpense(id, userId, ipAddress = null) {
  const expense = await Expense.findByPk(id);
  if (!expense) {
    throw new AppError('Gasto no encontrado.', 404);
  }

  await expense.destroy();

  await logActivity({
    userId,
    action: 'EXPENSE_SOFT_DELETED',
    entityType: 'expenses',
    entityId: expense.id,
    description: `Se anuló lógicamente el gasto "${expense.description}" (#${expense.id}).`,
    ipAddress,
  });

  return { id: expense.id };
}

module.exports = {
  listExpenses,
  getExpenseById,
  createExpense,
  updateExpense,
  payExpense,
  attachReceipt,
  softDeleteExpense,
};
