const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const Notification = sequelize.define(
  'Notification',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'user_id',
    },
    type: {
      type: DataTypes.ENUM(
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
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    referenceType: {
      type: DataTypes.STRING(60),
      allowNull: true,
      field: 'reference_type',
    },
    referenceId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'reference_id',
    },
    dedupKey: {
      type: DataTypes.STRING(160),
      allowNull: true,
      unique: true,
      field: 'dedup_key',
    },
    status: {
      type: DataTypes.ENUM('new', 'seen', 'resolved', 'postponed'),
      allowNull: false,
      defaultValue: 'new',
    },
    postponedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'postponed_until',
    },
  },
  {
    tableName: 'notifications',
    underscored: true,
  }
);

module.exports = Notification;
