const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const ExpenseItem = sequelize.define(
  'ExpenseItem',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    expenseId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'expense_id',
    },
    productName: {
      type: DataTypes.STRING(160),
      allowNull: false,
      field: 'product_name',
    },
    category: {
      type: DataTypes.ENUM(
        'hair_products',
        'dyes_color',
        'treatments',
        'nail_products',
        'disposables',
        'tools',
        'other'
      ),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 1.0,
    },
    unit: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'unidad',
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
    tableName: 'expense_items',
    underscored: true,
  }
);

module.exports = ExpenseItem;
