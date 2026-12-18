const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const Client = sequelize.define(
  'Client',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    fullName: {
      type: DataTypes.STRING(160),
      allowNull: false,
      field: 'full_name',
    },
    phone: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(180),
      allowNull: true,
    },
    birthDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: 'birth_date',
    },
    registeredAt: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'registered_at',
    },
    personalNotes: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'personal_notes',
    },
    servicePreferences: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'service_preferences',
    },
    observations: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
    createdBy: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'created_by',
    },
  },
  {
    tableName: 'clients',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

module.exports = Client;
