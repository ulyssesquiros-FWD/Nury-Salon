const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const Expense = sequelize.define(
  'Expense',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    supplierId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'supplier_id',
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
      allowNull: false,
    },
    totalAmount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      field: 'total_amount',
    },
    amountPaid: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      field: 'amount_paid',
    },
    paymentStatus: {
      type: DataTypes.ENUM('pending', 'partial', 'paid'),
      allowNull: false,
      defaultValue: 'paid',
      field: 'payment_status',
    },
    paidAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'paid_at',
    },
    purchaseDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'purchase_date',
    },
    paymentMethod: {
      type: DataTypes.ENUM('cash', 'sinpe_movil', 'bank_transfer', 'card', 'other'),
      allowNull: false,
      field: 'payment_method',
    },
    receiptUrl: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: 'receipt_url',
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
    tableName: 'expenses',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

module.exports = Expense;
