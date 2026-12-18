const cron = require('node-cron');
const env = require('../config/env');
const { runAutomationCycle } = require('../services/automation/reminder-engine.service');

let scheduledTask = null;

function startReminderScheduler() {
  if (env.NODE_ENV === 'test') {
    return null;
  }

  // Recuperación al iniciar el servidor (recupera recordatorios atrasados si estuvo apagado)
  setTimeout(async () => {
    try {
      const result = await runAutomationCycle({ trigger: 'startup_recovery' });
      console.log(
        `[CRON] Recuperación inicial completada: ${result.remindersCreated} recordatorios, ${result.notificationsCreated} notificaciones.`
      );
    } catch (err) {
      console.error('[CRON] Error en recuperación inicial:', err.message);
    }
  }, 2000);

  // Verificación periódica cada hora en America/Costa_Rica
  scheduledTask = cron.schedule(
    '0 * * * *',
    async () => {
      try {
        await runAutomationCycle({ trigger: 'hourly_cron' });
      } catch (err) {
        console.error('[CRON] Error en ciclo programado:', err.message);
      }
    },
    {
      timezone: 'America/Costa_Rica',
    }
  );

  console.log('[CRON] Motor automático de recordatorios programado (America/Costa_Rica).');
  return scheduledTask;
}

function stopReminderScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

module.exports = {
  startReminderScheduler,
  stopReminderScheduler,
};
