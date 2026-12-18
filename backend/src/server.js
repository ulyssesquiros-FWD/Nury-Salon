const env = require('./config/env');
const { sequelize } = require('./models');
const app = require('./app');
const { startReminderScheduler, stopReminderScheduler } = require('./jobs/reminder.scheduler');

let httpServer = null;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SHUTDOWN] Recibida señal ${signal}. Cerrando servicios limpiamente...`);

  stopReminderScheduler();

  const closeHttp = () =>
    new Promise((resolve) => {
      if (!httpServer) return resolve();
      httpServer.close(() => resolve());
    });

  try {
    await closeHttp();
    await sequelize.close();
    console.log('[SHUTDOWN] Servidor HTTP y conexión MySQL cerrados correctamente.');
    process.exit(0);
  } catch (err) {
    console.error('[SHUTDOWN] Error durante el cierre:', err.message);
    process.exit(1);
  }
}

async function start() {
  try {
    await sequelize.authenticate();
    console.log(`[DB] Conexión establecida con MySQL (${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME})`);
    console.log(`[TZ] Zona horaria activa: ${env.APP_TIMEZONE}`);

    if (env.SCHEDULER_ENABLED) {
      startReminderScheduler();
    } else {
      console.log('[CRON] Scheduler deshabilitado en esta instancia (SCHEDULER_ENABLED=false).');
    }

    httpServer = app.listen(env.PORT, () => {
      console.log(`[API] Nury's Salon backend escuchando en http://localhost:${env.PORT}/api/v1`);
    });

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[FATAL] No se pudo iniciar el servidor:', err.message);
    process.exit(1);
  }
}

start();
