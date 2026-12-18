const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const Payment = sequelize.define(
  'Payment',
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
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    paymentMethod: {
      type: DataTypes.ENUM('cash', 'sinpe_movil', 'bank_transfer', 'card', 'other'),
      allowNull: false,
      field: 'payment_method',
    },
    paidAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'paid_at',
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
  },
  {
    tableName: 'payments',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

module.exports = Payment;
