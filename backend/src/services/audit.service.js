const { ActivityLog } = require('../models');

async function logActivity({
  userId = null,
  action,
  entityType,
  entityId = null,
  description,
  metadata = null,
  ipAddress = null,
  transaction = null,
}) {
  return ActivityLog.create(
    {
      userId,
      action,
      entityType,
      entityId,
      description,
      metadata,
      ipAddress,
    },
    transaction ? { transaction } : undefined
  );
}

module.exports = { logActivity };
