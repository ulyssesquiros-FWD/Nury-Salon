'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('payment_reminders', 'dedup_key', {
      type: Sequelize.STRING(160),
      allowNull: true,
      unique: true,
      after: 'trigger_day_offset',
    });

    await queryInterface.addColumn('payment_reminders', 'executed_at', {
      type: Sequelize.DATE,
      allowNull: true,
      after: 'resolved_at',
    });

    await queryInterface.addColumn('payment_reminders', 'balance_snapshot', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
      after: 'trigger_day_offset',
    });

    await queryInterface.addColumn('business_settings', 'notification_schedule_time', {
      type: Sequelize.STRING(5),
      allowNull: false,
      defaultValue: '08:00',
      after: 'reminder_repeat_days',
    });

    await queryInterface.addColumn('business_settings', 'notification_preferences', {
      type: Sequelize.JSON,
      allowNull: true,
      after: 'notification_schedule_time',
    });

    await queryInterface.createTable('job_executions', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      job_name: {
        type: Sequelize.STRING(80),
        allowNull: false,
      },
      run_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM('running', 'completed', 'failed', 'skipped_locked'),
        allowNull: false,
        defaultValue: 'running',
      },
      started_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      finished_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      reminders_created: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      notifications_created: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      error_message: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      metadata: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('job_executions', ['job_name', 'run_date']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('job_executions');
    await queryInterface.removeColumn('business_settings', 'notification_preferences');
    await queryInterface.removeColumn('business_settings', 'notification_schedule_time');
    await queryInterface.removeColumn('payment_reminders', 'balance_snapshot');
    await queryInterface.removeColumn('payment_reminders', 'executed_at');
    await queryInterface.removeColumn('payment_reminders', 'dedup_key');
  },
};
