const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const JobExecution = sequelize.define(
  'JobExecution',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    jobName: {
      type: DataTypes.STRING(80),
      allowNull: false,
      field: 'job_name',
    },
    runDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'run_date',
    },
    status: {
      type: DataTypes.ENUM('running', 'completed', 'failed', 'skipped_locked'),
      allowNull: false,
      defaultValue: 'running',
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'started_at',
    },
    finishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'finished_at',
    },
    remindersCreated: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      field: 'reminders_created',
    },
    notificationsCreated: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      field: 'notifications_created',
    },
    errorMessage: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: 'error_message',
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
    },
  },
  {
    tableName: 'job_executions',
    underscored: true,
  }
);

module.exports = JobExecution;
