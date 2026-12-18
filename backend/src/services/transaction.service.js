const { Op } = require('sequelize');
const {
  sequelize,
  Appointment,
  Client,
  Notification,
  Payment,
  PaymentReminder,
  Service,
  ServiceTransaction,
  ServiceTransactionItem,
} = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { getCostaRicaDateString } = require('../utils/date');
const { roundMoney, addMoney, subtractMoney, multiplyMoney } = require('../utils/money');

function parsePaidAt(paidAt) {
  if (!paidAt) return new Date();
  // Si viene YYYY-MM-DD, interpretarlo en hora local Costa Rica (mediodía -06:00 para evitar desfase)
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(paidAt))) {
    return new Date(`${paidAt}T12:00:00-06:00`);
  }
  const parsed = new Date(paidAt);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('La fecha del pago no es válida.', 400);
  }
  return parsed;
}

async function listTransactions({
  status,
  pendingOnly = false,
  clientId,
  startDate,
  endDate,
  page = 1,
  limit = 25,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (pendingOnly) {
    where.balanceDue = { [Op.gt]: 0 };
    where.paymentStatus = { [Op.in]: ['pending', 'partial', 'overdue'] };
  } else if (status) {
    where.paymentStatus = status;
  }

  if (clientId) {
    where.clientId = Number(clientId);
  }

  if (startDate && endDate) {
    where.serviceDate = { [Op.between]: [startDate, endDate] };
  } else if (startDate) {
    where.serviceDate = { [Op.gte]: startDate };
  }

  const [{ rows, count }, allFiltered] = await Promise.all([
    ServiceTransaction.findAndCountAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
        {
          model: ServiceTransactionItem,
          as: 'items',
          attributes: ['id', 'serviceId', 'serviceNameSnapshot', 'quantity', 'unitPrice', 'lineTotal'],
        },
        {
          model: Payment,
          as: 'payments',
          attributes: ['id', 'amount', 'paymentMethod', 'paidAt', 'notes'],
        },
      ],
      distinct: true,
      order: [
        ['serviceDate', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
      offset,
    }),
    ServiceTransaction.findAll({
      where,
      attributes: ['totalAmount', 'amountPaid', 'balanceDue'],
    }),
  ]);

  const summary = allFiltered.reduce(
    (acc, tx) => ({
      totalSales: addMoney(acc.totalSales, tx.totalAmount),
      totalCollected: addMoney(acc.totalCollected, tx.amountPaid),
      totalPendingBalance: addMoney(acc.totalPendingBalance, tx.balanceDue),
    }),
    { totalSales: 0, totalCollected: 0, totalPendingBalance: 0 }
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

async function getTransactionById(id) {
  const tx = await ServiceTransaction.findByPk(id, {
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
      {
        model: ServiceTransactionItem,
        as: 'items',
        attributes: ['id', 'serviceId', 'serviceNameSnapshot', 'quantity', 'unitPrice', 'lineTotal'],
      },
      {
        model: Payment,
        as: 'payments',
        attributes: ['id', 'amount', 'paymentMethod', 'paidAt', 'notes'],
      },
      {
        model: Appointment,
        as: 'appointment',
        attributes: ['id', 'appointmentDate', 'startTime', 'endTime', 'status'],
      },
    ],
    order: [[{ model: Payment, as: 'payments' }, 'paidAt', 'DESC']],
  });

  if (!tx) {
    throw new AppError('Operación no encontrada.', 404);
  }

  return tx;
}

async function createTransaction(data, userId, ipAddress = null) {
  const createdId = await sequelize.transaction(async (t) => {
    const client = await Client.findByPk(data.clientId, { transaction: t });
    if (!client) {
      throw new AppError('La clienta seleccionada no existe.', 404);
    }

    if (data.appointmentId) {
      const appointment = await Appointment.findByPk(data.appointmentId, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!appointment) {
        throw new AppError('La cita seleccionada no existe.', 404);
      }

      const existingTx = await ServiceTransaction.findOne({
        where: { appointmentId: data.appointmentId },
        transaction: t,
      });
      if (existingTx) {
        throw new AppError(
          'Esta cita ya tiene un ingreso registrado. No se permite duplicar ingresos de la misma cita.',
          409
        );
      }

      if (appointment.status !== 'completed') {
        await appointment.update({ status: 'completed', updatedBy: userId }, { transaction: t });
      }
    }

    // Resolver ítems conservando precio histórico
    const resolvedItems = [];
    for (const item of data.items) {
      let service = null;
      if (item.serviceId) {
        service = await Service.findByPk(item.serviceId, { transaction: t });
        if (!service) {
          throw new AppError(`El servicio #${item.serviceId} no existe.`, 404);
        }
      }

      const serviceNameSnapshot =
        item.serviceNameSnapshot?.trim() || service?.name || '';
      if (!serviceNameSnapshot) {
        throw new AppError('Cada servicio debe indicar su nombre.', 400);
      }

      const unitPrice = roundMoney(
        item.unitPrice !== undefined ? item.unitPrice : service?.defaultPrice ?? 0
      );
      const quantity = Number(item.quantity || 1);
      const lineTotal = multiplyMoney(unitPrice, quantity);

      resolvedItems.push({
        serviceId: service ? service.id : null,
        serviceNameSnapshot,
        quantity,
        unitPrice,
        lineTotal,
      });
    }

    const subtotal = resolvedItems.reduce((acc, i) => addMoney(acc, i.lineTotal), 0);
    const discount = roundMoney(data.discount || 0);
    if (discount > subtotal) {
      throw new AppError('El descuento no puede ser mayor al subtotal de los servicios.', 400);
    }

    const totalAmount = subtractMoney(subtotal, discount);
    const initialAmt = roundMoney(data.initialPayment?.amount || 0);
    if (initialAmt > totalAmount) {
      throw new AppError('El monto pagado inicial no puede superar el total del servicio.', 400);
    }

    const balanceDue = subtractMoney(totalAmount, initialAmt);
    const paymentStatus =
      balanceDue === 0 ? 'paid' : initialAmt > 0 ? 'partial' : 'pending';

    const serviceDate = data.serviceDate || getCostaRicaDateString();

    const tx = await ServiceTransaction.create(
      {
        appointmentId: data.appointmentId || null,
        clientId: client.id,
        serviceDate,
        subtotal,
        discount,
        totalAmount,
        amountPaid: initialAmt,
        balanceDue,
        paymentStatus,
        notes: data.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
      { transaction: t }
    );

    await ServiceTransactionItem.bulkCreate(
      resolvedItems.map((i) => ({ ...i, transactionId: tx.id })),
      { transaction: t }
    );

    if (initialAmt > 0) {
      await Payment.create(
        {
          transactionId: tx.id,
          clientId: client.id,
          amount: initialAmt,
          paymentMethod: data.initialPayment.paymentMethod,
          paidAt: parsePaidAt(data.initialPayment.paidAt),
          notes: data.initialPayment.notes ?? null,
          createdBy: userId,
        },
        { transaction: t }
      );
    }

    await logActivity({
      userId,
      action: 'TRANSACTION_CREATED',
      entityType: 'service_transactions',
      entityId: tx.id,
      description: `Se registró servicio para ${client.fullName} por ₡${totalAmount} (abonado: ₡${initialAmt}, saldo: ₡${balanceDue}).`,
      metadata: {
        appointmentId: data.appointmentId || null,
        totalAmount,
        amountPaid: initialAmt,
        balanceDue,
      },
      ipAddress,
      transaction: t,
    });

    return tx.id;
  });

  return getTransactionById(createdId);
}

async function softDeleteTransaction(id, userId, ipAddress = null) {
  const tx = await ServiceTransaction.findByPk(id);
  if (!tx) {
    throw new AppError('Operación no encontrada.', 404);
  }

  await tx.destroy(); // paranoid: true (eliminación lógica)

  // Cancelar recordatorios futuros abiertos de la operación anulada
  await PaymentReminder.update(
    { status: 'cancelled', resolvedBy: userId, resolvedAt: new Date() },
    {
      where: {
        transactionId: tx.id,
        status: { [Op.in]: ['pending', 'notified', 'postponed'] },
      },
    }
  );

  await logActivity({
    userId,
    action: 'TRANSACTION_SOFT_DELETED',
    entityType: 'service_transactions',
    entityId: tx.id,
    description: `Se anuló lógicamente la operación financiera #${tx.id}.`,
    ipAddress,
  });

  return { id: tx.id };
}

async function listPayments({
  clientId,
  transactionId,
  paymentMethod,
  startDate,
  endDate,
  page = 1,
  limit = 25,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (clientId) where.clientId = Number(clientId);
  if (transactionId) where.transactionId = Number(transactionId);
  if (paymentMethod) where.paymentMethod = paymentMethod;
  if (startDate && endDate) {
    where.paidAt = {
      [Op.between]: [
        new Date(`${startDate}T00:00:00-06:00`),
        new Date(`${endDate}T23:59:59-06:00`),
      ],
    };
  }

  const { rows, count } = await Payment.findAndCountAll({
    where,
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
      {
        model: ServiceTransaction,
        as: 'transaction',
        attributes: ['id', 'serviceDate', 'totalAmount', 'balanceDue', 'paymentStatus'],
      },
    ],
    order: [['paidAt', 'DESC']],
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

async function registerPayment(data, userId, ipAddress = null) {
  const result = await sequelize.transaction(async (t) => {
    const tx = await ServiceTransaction.findByPk(data.transactionId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!tx) {
      throw new AppError('La operación de servicio no existe.', 404);
    }

    const currentBalance = roundMoney(tx.balanceDue);
    if (currentBalance <= 0) {
      throw new AppError('Esta operación ya está pagada en su totalidad.', 400);
    }

    const paymentAmount = roundMoney(data.amount);
    if (paymentAmount <= 0) {
      throw new AppError('El monto del pago debe ser mayor a cero.', 400);
    }

    if (paymentAmount > currentBalance) {
      throw new AppError(
        `El abono (₡${paymentAmount}) no puede superar el saldo pendiente (₡${currentBalance}).`,
        400
      );
    }

    const payment = await Payment.create(
      {
        transactionId: tx.id,
        clientId: tx.clientId,
        amount: paymentAmount,
        paymentMethod: data.paymentMethod,
        paidAt: parsePaidAt(data.paidAt),
        notes: data.notes ?? null,
        createdBy: userId,
      },
      { transaction: t }
    );

    const paymentsSum = await Payment.sum('amount', {
      where: { transactionId: tx.id },
      transaction: t,
    });

    const newAmountPaid = roundMoney(paymentsSum || 0);
    const newBalanceDue = Math.max(0, subtractMoney(tx.totalAmount, newAmountPaid));
    const newStatus = newBalanceDue === 0 ? 'paid' : 'partial';

    await tx.update(
      {
        amountPaid: newAmountPaid,
        balanceDue: newBalanceDue,
        paymentStatus: newStatus,
        updatedBy: userId,
      },
      { transaction: t }
    );

    if (newBalanceDue === 0) {
      const openReminders = await PaymentReminder.findAll({
        where: {
          transactionId: tx.id,
          status: { [Op.in]: ['pending', 'notified', 'postponed', 'unpaid_kept'] },
        },
        attributes: ['id'],
        transaction: t,
      });
      const reminderIds = openReminders.map((r) => r.id);

      // Cancelar recordatorios futuros abiertos sin borrar historial previo
      await PaymentReminder.update(
        {
          status: 'cancelled',
          resolvedBy: userId,
          resolvedAt: new Date(),
          notes: 'Deuda saldada en su totalidad.',
        },
        {
          where: {
            transactionId: tx.id,
            status: { [Op.in]: ['pending', 'notified', 'postponed'] },
          },
          transaction: t,
        }
      );

      if (reminderIds.length > 0) {
        await Notification.update(
          { status: 'resolved' },
          {
            where: {
              referenceType: 'payment_reminder',
              referenceId: { [Op.in]: reminderIds },
              status: { [Op.in]: ['new', 'seen', 'postponed'] },
            },
            transaction: t,
          }
        );
      }

      await Notification.update(
        { status: 'resolved' },
        {
          where: {
            referenceType: 'service_transaction',
            referenceId: tx.id,
            status: { [Op.in]: ['new', 'seen', 'postponed'] },
          },
          transaction: t,
        }
      );
    } else {
      // Abono parcial: actualizar snapshot de saldo en recordatorios activos sin duplicar
      await PaymentReminder.update(
        { balanceSnapshot: newBalanceDue },
        {
          where: {
            transactionId: tx.id,
            status: { [Op.in]: ['pending', 'notified', 'postponed'] },
          },
          transaction: t,
        }
      );
    }

    await logActivity({
      userId,
      action: 'PAYMENT_RECORDED',
      entityType: 'payments',
      entityId: payment.id,
      description: `Se registró un pago de ₡${paymentAmount} (${data.paymentMethod}) para la operación #${tx.id}. Nuevo saldo: ₡${newBalanceDue}.`,
      metadata: {
        transactionId: tx.id,
        amount: paymentAmount,
        paymentMethod: data.paymentMethod,
        newBalanceDue,
        paymentStatus: newStatus,
      },
      ipAddress,
      transaction: t,
    });

    return { paymentId: payment.id, transactionId: tx.id };
  });

  const [payment, transaction] = await Promise.all([
    Payment.findByPk(result.paymentId, {
      include: [{ model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] }],
    }),
    getTransactionById(result.transactionId),
  ]);

  return { payment, transaction };
}

module.exports = {
  listTransactions,
  getTransactionById,
  createTransaction,
  softDeleteTransaction,
  listPayments,
  registerPayment,
};
