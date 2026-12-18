const appointmentService = require('../services/appointment.service');

async function index(req, res, next) {
  try {
    const items = await appointmentService.listAppointments({
      date: req.query.date,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      status: req.query.status,
      clientId: req.query.clientId,
    });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
}

async function show(req, res, next) {
  try {
    const appointment = await appointmentService.getAppointmentById(req.params.id);
    res.json({ ok: true, appointment });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const appointment = await appointmentService.createAppointment(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Cita agendada correctamente.',
      appointment,
    });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const appointment = await appointmentService.updateAppointment(
      req.params.id,
      req.body,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Cita actualizada correctamente.',
      appointment,
    });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const appointment = await appointmentService.updateAppointmentStatus(
      req.params.id,
      req.body.status,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Estado de la cita actualizado.',
      appointment,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  index,
  show,
  create,
  update,
  updateStatus,
};
