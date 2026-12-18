const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const ServiceTransaction = sequelize.define(
  'ServiceTransaction',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    appointmentId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      unique: true,
      field: 'appointment_id',
    },
    clientId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'client_id',
    },
    serviceDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'service_date',
    },
    subtotal: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    discount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    totalAmount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      field: 'total_amount',
    },
    amountPaid: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      field: 'amount_paid',
    },
    balanceDue: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
      field: 'balance_due',
    },
    paymentStatus: {
      type: DataTypes.ENUM('pending', 'partial', 'paid', 'overdue'),
      allowNull: false,
      defaultValue: 'pending',
      field: 'payment_status',
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    createdBy: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'created_by',
    },
    updatedBy: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'updated_by',
    },
  },
  {
    tableName: 'service_transactions',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

module.exports = ServiceTransaction;
