'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('notifications', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      type: {
        type: Sequelize.ENUM(
          'appointment_upcoming',
          'appointment_tomorrow',
          'payment_confirmation',
          'payment_overdue',
          'reminder_due',
          'expense_alert',
          'system'
        ),
        allowNull: false,
      },
      title: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      reference_type: {
        type: Sequelize.STRING(60),
        allowNull: true,
      },
      reference_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
      },
      dedup_key: {
        type: Sequelize.STRING(160),
        allowNull: true,
        unique: true,
      },
      status: {
        type: Sequelize.ENUM('new', 'seen', 'resolved', 'postponed'),
        allowNull: false,
        defaultValue: 'new',
      },
      postponed_until: {
        type: Sequelize.DATE,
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

    await queryInterface.addIndex('notifications', ['status', 'created_at']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('notifications');
  },
};
