const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const ServiceTransactionItem = sequelize.define(
  'ServiceTransactionItem',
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
    serviceId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'service_id',
    },
    serviceNameSnapshot: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: 'service_name_snapshot',
    },
    quantity: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    unitPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      field: 'unit_price',
    },
    lineTotal: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      field: 'line_total',
    },
  },
  {
    tableName: 'service_transaction_items',
    underscored: true,
  }
);

module.exports = ServiceTransactionItem;
