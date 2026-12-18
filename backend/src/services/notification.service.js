const { Op } = require('sequelize');
const { Notification } = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');

async function listNotifications({ type, status, startDate, endDate, page = 1, limit = 20 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (type) where.type = type;
  if (status) where.status = status;
  if (startDate && endDate) {
    where.created_at = {
      [Op.between]: [
        new Date(`${startDate}T00:00:00-06:00`),
        new Date(`${endDate}T23:59:59-06:00`),
      ],
    };
  }

  const [{ rows, count }, unreadCount] = await Promise.all([
    Notification.findAndCountAll({
      where,
      order: [
        ['status', 'ASC'],
        ['created_at', 'DESC'],
      ],
      limit: safeLimit,
      offset,
    }),
    Notification.count({ where: { status: 'new' } }),
  ]);

  return {
    items: rows,
    unreadCount,
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(count / safeLimit) || 1,
    },
  };
}

async function getUnreadCount() {
  const unreadCount = await Notification.count({ where: { status: 'new' } });
  return { unreadCount };
}

async function updateStatus(id, { status, postponedUntil }, user, ipAddress = null) {
  const notif = await Notification.findByPk(id);
  if (!notif) {
    throw new AppError('Notificación no encontrada.', 404);
  }

  const payload = { status };
  if (status === 'postponed' && postponedUntil) {
    payload.postponedUntil = new Date(`${postponedUntil}T08:00:00-06:00`);
  }

  await notif.update(payload);

  if (status === 'resolved' || status === 'postponed') {
    await logActivity({
      userId: user.id,
      action: `NOTIFICATION_${status.toUpperCase()}`,
      entityType: 'notifications',
      entityId: notif.id,
      description: `Notificación "${notif.title}" marcada como ${status}.`,
      ipAddress,
    });
  }

  return notif;
}

async function markAllSeen() {
  const [updated] = await Notification.update(
    { status: 'seen' },
    { where: { status: 'new' } }
  );
  return { updated };
}

module.exports = {
  listNotifications,
  getUnreadCount,
  updateStatus,
  markAllSeen,
};
