const { sequelize, JobExecution } = require('../models');
const env = require('../config/env');

async function getHealth(req, res, next) {
  try {
    await sequelize.authenticate();
    await sequelize.query('SELECT 1 AS ok');

    const lastJob = await JobExecution.findOne({
      where: { jobName: 'reminder_engine' },
      attributes: [
        'id',
        'runDate',
        'status',
        'startedAt',
        'finishedAt',
        'remindersCreated',
        'notificationsCreated',
      ],
      order: [['id', 'DESC']],
    }).catch(() => null);

    res.json({
      ok: true,
      service: "Nury's Salon API",
      environment: env.NODE_ENV,
      timezone: env.APP_TIMEZONE,
      uptimeSeconds: Math.round(process.uptime()),
      database: 'connected',
      scheduler: {
        enabled: env.SCHEDULER_ENABLED,
        lastExecution: lastJob || null,
      },
      ai: {
        enabled: env.AI_ENABLED,
        deepseekConfigured: Boolean(env.DEEPSEEK_API_KEY && env.DEEPSEEK_API_KEY.trim()),
        model: env.DEEPSEEK_MODEL,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getHealth };
