const { Op } = require('sequelize');
const {
  sequelize,
  Appointment,
  AppointmentService,
  Client,
  Service,
  ServiceTransaction,
} = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { normalizeTime, addMinutesToTime, timeToMinutes } = require('../utils/date');
const { roundMoney } = require('../utils/money');

async function validateNoOverlap({
  appointmentDate,
  startTime,
  endTime,
  excludeAppointmentId = null,
  transaction = null,
}) {
  const newStart = timeToMinutes(startTime);
  const newEnd = timeToMinutes(endTime);

  if (newEnd <= newStart) {
    throw new AppError('La hora de finalización debe ser posterior a la hora de inicio.', 400);
  }

  const sameDayAppointments = await Appointment.findAll({
    where: {
      appointmentDate,
      status: { [Op.notIn]: ['cancelled', 'no_show'] },
      ...(excludeAppointmentId ? { id: { [Op.ne]: excludeAppointmentId } } : {}),
    },
    include: [{ model: Client, as: 'client', attributes: ['id', 'fullName'] }],
    transaction,
  });

  for (const existing of sameDayAppointments) {
    const exStart = timeToMinutes(existing.startTime);
    const exEnd = timeToMinutes(existing.endTime);

    if (newStart < exEnd && newEnd > exStart) {
      const exRange = `${String(existing.startTime).slice(0, 5)} a ${String(existing.endTime).slice(0, 5)}`;
      const clientName = existing.client?.fullName || 'otra clienta';
      throw new AppError(
        `Conflicto de horario: ya existe una cita con ${clientName} de ${exRange}.`,
        409
      );
    }
  }
}

async function resolveServices(serviceIds, transaction = null) {
  const uniqueIds = [...new Set(serviceIds.map(Number))];
  const services = await Service.findAll({
    where: { id: { [Op.in]: uniqueIds }, isActive: true },
    transaction,
  });

  if (services.length !== uniqueIds.length) {
    throw new AppError('Uno o más servicios seleccionados no existen o están inactivos.', 400);
  }

  const byId = new Map(services.map((s) => [s.id, s]));
  return serviceIds.map((id) => byId.get(Number(id)));
}

async function listAppointments({ date, startDate, endDate, status, clientId }) {
  const where = {};

  if (date) {
    where.appointmentDate = date;
  } else if (startDate && endDate) {
    where.appointmentDate = { [Op.between]: [startDate, endDate] };
  } else if (startDate) {
    where.appointmentDate = { [Op.gte]: startDate };
  }

  if (status) {
    where.status = status;
  }
  if (clientId) {
    where.clientId = Number(clientId);
  }

  return Appointment.findAll({
    where,
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
      {
        model: AppointmentService,
        as: 'appointmentServices',
        attributes: ['id', 'serviceId', 'serviceNameSnapshot', 'unitPrice', 'durationMin'],
      },
      {
        model: ServiceTransaction,
        as: 'transaction',
        attributes: ['id', 'totalAmount', 'amountPaid', 'balanceDue', 'paymentStatus'],
      },
    ],
    order: [
      ['appointmentDate', 'ASC'],
      ['startTime', 'ASC'],
    ],
  });
}

async function getAppointmentById(id) {
  const appointment = await Appointment.findByPk(id, {
    include: [
      { model: Client, as: 'client', attributes: ['id', 'fullName', 'phone'] },
      {
        model: AppointmentService,
        as: 'appointmentServices',
        attributes: ['id', 'serviceId', 'serviceNameSnapshot', 'unitPrice', 'durationMin'],
      },
      {
        model: ServiceTransaction,
        as: 'transaction',
        attributes: ['id', 'totalAmount', 'amountPaid', 'balanceDue', 'paymentStatus'],
      },
    ],
  });

  if (!appointment) {
    throw new AppError('Cita no encontrada.', 404);
  }

  return appointment;
}

async function createAppointment(data, userId, ipAddress = null) {
  const createdId = await sequelize.transaction(async (t) => {
    const client = await Client.findByPk(data.clientId, { transaction: t });
    if (!client || !client.isActive) {
      throw new AppError('La clienta seleccionada no existe o está inactiva.', 404);
    }

    const orderedServices = await resolveServices(data.serviceIds, t);
    const totalDuration =
      data.durationOverrideMin ||
      orderedServices.reduce((acc, s) => acc + Number(s.estimatedDurationMin), 0);
    const estimatedTotal = roundMoney(
      orderedServices.reduce((acc, s) => acc + Number(s.defaultPrice), 0)
    );

    const startTime = normalizeTime(data.startTime);
    const endTime = addMinutesToTime(startTime, totalDuration);

    await validateNoOverlap({
      appointmentDate: data.appointmentDate,
      startTime,
      endTime,
      transaction: t,
    });

    const appointment = await Appointment.create(
      {
        clientId: client.id,
        appointmentDate: data.appointmentDate,
        startTime,
        endTime,
        estimatedTotal,
        status: 'scheduled',
        notes: data.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
      { transaction: t }
    );

    await AppointmentService.bulkCreate(
      orderedServices.map((s) => ({
        appointmentId: appointment.id,
        serviceId: s.id,
        serviceNameSnapshot: s.name,
        unitPrice: roundMoney(s.defaultPrice),
        durationMin: s.estimatedDurationMin,
      })),
      { transaction: t }
    );

    await logActivity({
      userId,
      action: 'APPOINTMENT_CREATED',
      entityType: 'appointments',
      entityId: appointment.id,
      description: `Cita agendada para ${client.fullName} el ${data.appointmentDate} a las ${startTime.slice(0, 5)}.`,
      ipAddress,
      transaction: t,
    });

    return appointment.id;
  });

  return getAppointmentById(createdId);
}

async function updateAppointment(id, data, userId, ipAddress = null) {
  await sequelize.transaction(async (t) => {
    const appointment = await Appointment.findByPk(id, {
      include: [{ model: AppointmentService, as: 'appointmentServices' }],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!appointment) {
      throw new AppError('Cita no encontrada.', 404);
    }

    if (data.clientId && data.clientId !== appointment.clientId) {
      const client = await Client.findByPk(data.clientId, { transaction: t });
      if (!client || !client.isActive) {
        throw new AppError('La clienta seleccionada no existe o está inactiva.', 404);
      }
    }

    let totalDuration = (appointment.appointmentServices || []).reduce(
      (acc, s) => acc + Number(s.durationMin),
      0
    );
    let estimatedTotal = Number(appointment.estimatedTotal);
    let resolvedServices = null;

    if (data.serviceIds && data.serviceIds.length > 0) {
      resolvedServices = await resolveServices(data.serviceIds, t);
      totalDuration = resolvedServices.reduce((acc, s) => acc + Number(s.estimatedDurationMin), 0);
      estimatedTotal = roundMoney(
        resolvedServices.reduce((acc, s) => acc + Number(s.defaultPrice), 0)
      );
    }

    if (data.durationOverrideMin) {
      totalDuration = data.durationOverrideMin;
    }

    const nextDate = data.appointmentDate || appointment.appointmentDate;
    const nextStart = data.startTime ? normalizeTime(data.startTime) : appointment.startTime;
    const nextEnd = addMinutesToTime(nextStart, totalDuration || 60);

    if (!['cancelled', 'no_show'].includes(appointment.status)) {
      await validateNoOverlap({
        appointmentDate: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        excludeAppointmentId: appointment.id,
        transaction: t,
      });
    }

    await appointment.update(
      {
        clientId: data.clientId ?? appointment.clientId,
        appointmentDate: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        estimatedTotal,
        notes: data.notes !== undefined ? data.notes : appointment.notes,
        updatedBy: userId,
      },
      { transaction: t }
    );

    if (resolvedServices) {
      await AppointmentService.destroy({
        where: { appointmentId: appointment.id },
        transaction: t,
      });
      await AppointmentService.bulkCreate(
        resolvedServices.map((s) => ({
          appointmentId: appointment.id,
          serviceId: s.id,
          serviceNameSnapshot: s.name,
          unitPrice: roundMoney(s.defaultPrice),
          durationMin: s.estimatedDurationMin,
        })),
        { transaction: t }
      );
    }

    await logActivity({
      userId,
      action: 'APPOINTMENT_UPDATED',
      entityType: 'appointments',
      entityId: appointment.id,
      description: `Se modificó o reprogramó la cita #${appointment.id} (${nextDate} ${nextStart.slice(0, 5)}).`,
      ipAddress,
      transaction: t,
    });
  });

  return getAppointmentById(id);
}

async function updateAppointmentStatus(id, status, userId, ipAddress = null) {
  const appointment = await Appointment.findByPk(id);
  if (!appointment) {
    throw new AppError('Cita no encontrada.', 404);
  }

  // Si se reactiva una cita cancelada o no_show, validar que no choque con otra cita
  if (
    ['cancelled', 'no_show'].includes(appointment.status) &&
    !['cancelled', 'no_show'].includes(status)
  ) {
    await validateNoOverlap({
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      excludeAppointmentId: appointment.id,
    });
  }

  await appointment.update({ status, updatedBy: userId });

  await logActivity({
    userId,
    action: 'APPOINTMENT_STATUS_CHANGED',
    entityType: 'appointments',
    entityId: appointment.id,
    description: `La cita #${appointment.id} cambió a estado "${status}".`,
    ipAddress,
  });

  return getAppointmentById(id);
}

module.exports = {
  listAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
};
