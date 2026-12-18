const notificationService = require('../services/notification.service');

async function index(req, res, next) {
  try {
    const result = await notificationService.listNotifications({
      type: req.query.type,
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function unreadCount(req, res, next) {
  try {
    const result = await notificationService.getUnreadCount();
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const notification = await notificationService.updateStatus(
      req.params.id,
      req.body,
      req.user,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Notificación actualizada.',
      notification,
    });
  } catch (err) {
    next(err);
  }
}

async function markAllSeen(req, res, next) {
  try {
    const result = await notificationService.markAllSeen();
    res.json({
      ok: true,
      message: 'Todas las notificaciones nuevas fueron marcadas como vistas.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  index,
  unreadCount,
  updateStatus,
  markAllSeen,
};
