const { BusinessSetting } = require('../models');
const { logActivity } = require('../services/audit.service');

async function getOrCreateSettings() {
  let settings = await BusinessSetting.findOne();
  if (!settings) {
    settings = await BusinessSetting.create({
      businessName: "Nury's Salon",
      currency: 'CRC',
      timezone: 'America/Costa_Rica',
      businessHours: { open: '08:00', close: '18:00' },
      workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
      reminderDays: [1, 3, 7],
      reminderRepeatDays: 7,
      whatsappEnabled: false,
      onboardingCompleted: false,
    });
  }
  return settings;
}

async function getSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    res.json({ ok: true, settings });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    await settings.update(req.body);

    await logActivity({
      userId: req.user.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'business_settings',
      entityId: settings.id,
      description: 'Se actualizó la configuración del negocio.',
      metadata: { updatedFields: Object.keys(req.body) },
      ipAddress: req.ip,
    });

    res.json({
      ok: true,
      message: 'Configuración guardada correctamente.',
      settings,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSettings,
  updateSettings,
};
