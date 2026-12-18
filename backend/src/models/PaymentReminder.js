const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const PaymentReminder = sequelize.define(
  'PaymentReminder',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    transactionId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'transaction_id',
    },
    clientId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'client_id',
    },
    scheduledDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'scheduled_date',
    },
    triggerDayOffset: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
      field: 'trigger_day_offset',
    },
    dedupKey: {
      type: DataTypes.STRING(160),
      allowNull: true,
      unique: true,
      field: 'dedup_key',
    },
    balanceSnapshot: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      field: 'balance_snapshot',
    },
    status: {
      type: DataTypes.ENUM(
        'pending',
        'notified',
        'paid_confirmed',
        'unpaid_kept',
        'postponed',
        'cancelled'
      ),
      allowNull: false,
      defaultValue: 'pending',
    },
    nextFollowupDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: 'next_followup_date',
    },
    suggestedMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'suggested_message',
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resolvedBy: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'resolved_by',
    },
    resolvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'resolved_at',
    },
    executedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'executed_at',
    },
  },
  {
    tableName: 'payment_reminders',
    underscored: true,
  }
);

module.exports = PaymentReminder;
