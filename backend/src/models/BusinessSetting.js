const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const BusinessSetting = sequelize.define(
  'BusinessSetting',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    businessName: {
      type: DataTypes.STRING(160),
      allowNull: false,
      defaultValue: "Nury's Salon",
      field: 'business_name',
    },
    logoUrl: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: 'logo_url',
    },
    phone: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    address: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    businessHours: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'business_hours',
    },
    workingDays: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'working_days',
    },
    currency: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'CRC',
    },
    timezone: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'America/Costa_Rica',
    },
    reminderDays: {
      type: DataTypes.JSON,
      allowNull: false,
      field: 'reminder_days',
    },
    reminderRepeatDays: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 7,
      field: 'reminder_repeat_days',
    },
    notificationScheduleTime: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: '08:00',
      field: 'notification_schedule_time',
    },
    notificationPreferences: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'notification_preferences',
    },
    whatsappEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'whatsapp_enabled',
    },
    onboardingCompleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'onboarding_completed',
    },
  },
  {
    tableName: 'business_settings',
    underscored: true,
  }
);

module.exports = BusinessSetting;
