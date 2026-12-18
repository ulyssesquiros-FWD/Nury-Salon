'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('business_settings', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      business_name: {
        type: Sequelize.STRING(160),
        allowNull: false,
        defaultValue: "Nury's Salon",
      },
      logo_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      phone: {
        type: Sequelize.STRING(40),
        allowNull: true,
      },
      address: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      business_hours: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      working_days: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      currency: {
        type: Sequelize.STRING(10),
        allowNull: false,
        defaultValue: 'CRC',
      },
      timezone: {
        type: Sequelize.STRING(60),
        allowNull: false,
        defaultValue: 'America/Costa_Rica',
      },
      reminder_days: {
        type: Sequelize.JSON,
        allowNull: false,
      },
      reminder_repeat_days: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 7,
      },
      whatsapp_enabled: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      onboarding_completed: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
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
  },

  async down(queryInterface) {
    await queryInterface.dropTable('business_settings');
  },
};
