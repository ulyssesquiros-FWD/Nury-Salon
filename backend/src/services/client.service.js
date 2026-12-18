const { Op } = require('sequelize');
const {
  Client,
  Appointment,
  AppointmentService,
  ServiceTransaction,
  ServiceTransactionItem,
  Payment,
} = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { getCostaRicaDateString } = require('../utils/date');
const { roundMoney } = require('../utils/money');

function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

async function ensureUniqueClient(phone, excludeId = null) {
  const normalizedPhone = normalizePhoneDigits(phone);
  if (!normalizedPhone) return;

  const candidates = await Client.findAll({
    where: excludeId ? { id: { [Op.ne]: excludeId } } : undefined,
    attributes: ['id', 'fullName', 'phone', 'isActive'],
  });

  const samePhone = candidates.find(
    (c) => normalizePhoneDigits(c.phone) === normalizedPhone
  );
  if (samePhone) {
    throw new AppError(
      `Ya existe una clienta registrada con ese teléfono (${samePhone.fullName}).`,
      409
    );
  }
}

async function listClients({ search = '', includeInactive = false, page = 1, limit = 25 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (!includeInactive) {
    where.isActive = true;
  }
  const term = String(search || '').trim();
  if (term) {
    where[Op.or] = [
      { fullName: { [Op.like]: `%${term}%` } },
      { phone: { [Op.like]: `%${term}%` } },
    ];
  }

  const { rows, count } = await Client.findAndCountAll({
    where,
    order: [
      ['isActive', 'DESC'],
      ['fullName', 'ASC'],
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

async function getClientProfile(clientId) {
  const client = await Client.findByPk(clientId);
  if (!client) {
    throw new AppError('Clienta no encontrada.', 404);
  }

  const [appointments, transactions, payments] = await Promise.all([
    Appointment.findAll({
      where: { clientId: client.id },
      include: [
        {
          model: AppointmentService,
          as: 'appointmentServices',
          attributes: ['id', 'serviceId', 'serviceNameSnapshot', 'unitPrice', 'durationMin'],
        },
      ],
      order: [
        ['appointmentDate', 'DESC'],
        ['startTime', 'DESC'],
      ],
    }),
    ServiceTransaction.findAll({
      where: { clientId: client.id },
      include: [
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
      order: [
        ['serviceDate', 'DESC'],
        ['id', 'DESC'],
      ],
    }),
    Payment.findAll({
      where: { clientId: client.id },
      order: [['paidAt', 'DESC']],
    }),
  ]);

  const totalBilled = roundMoney(
    transactions.reduce((acc, tx) => acc + Number(tx.totalAmount || 0), 0)
  );
  const totalPaid = roundMoney(
    payments.reduce((acc, p) => acc + Number(p.amount || 0), 0)
  );
  const totalPending = roundMoney(
    transactions.reduce((acc, tx) => acc + Number(tx.balanceDue || 0), 0)
  );

  return {
    client,
    summary: {
      appointmentsCount: appointments.length,
      servicesCount: transactions.length,
      totalBilled,
      totalPaid,
      totalPending,
    },
    appointments,
    transactions,
    payments,
  };
}

async function createClient(data, userId, ipAddress = null) {
  await ensureUniqueClient(data.phone);

  const client = await Client.create({
    ...data,
    registeredAt: data.registeredAt || getCostaRicaDateString(),
    isActive: true,
    createdBy: userId,
  });

  await logActivity({
    userId,
    action: 'CLIENT_CREATED',
    entityType: 'clients',
    entityId: client.id,
    description: `Se registró a la clienta ${client.fullName}.`,
    ipAddress,
  });

  return client;
}

async function updateClient(clientId, data, userId, ipAddress = null) {
  const client = await Client.findByPk(clientId);
  if (!client) {
    throw new AppError('Clienta no encontrada.', 404);
  }

  const nextPhone = data.phone ?? client.phone;
  await ensureUniqueClient(nextPhone, client.id);

  await client.update(data);

  await logActivity({
    userId,
    action: 'CLIENT_UPDATED',
    entityType: 'clients',
    entityId: client.id,
    description: `Se actualizó la información de ${client.fullName}.`,
    metadata: { updatedFields: Object.keys(data) },
    ipAddress,
  });

  return client;
}

async function setClientStatus(clientId, isActive, userId, ipAddress = null) {
  const client = await Client.findByPk(clientId);
  if (!client) {
    throw new AppError('Clienta no encontrada.', 404);
  }

  await client.update({ isActive });

  await logActivity({
    userId,
    action: isActive ? 'CLIENT_ACTIVATED' : 'CLIENT_DEACTIVATED',
    entityType: 'clients',
    entityId: client.id,
    description: `Se ${isActive ? 'reactivó' : 'desactivó'} a la clienta ${client.fullName}.`,
    ipAddress,
  });

  return client;
}

module.exports = {
  listClients,
  getClientProfile,
  createClient,
  updateClient,
  setClientStatus,
};
