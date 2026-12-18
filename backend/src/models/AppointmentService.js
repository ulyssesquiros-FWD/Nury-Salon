const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const AppointmentService = sequelize.define(
  'AppointmentService',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    appointmentId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'appointment_id',
    },
    serviceId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'service_id',
    },
    serviceNameSnapshot: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: 'service_name_snapshot',
    },
    unitPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      field: 'unit_price',
    },
    durationMin: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'duration_min',
    },
  },
  {
    tableName: 'appointment_services',
    underscored: true,
  }
);

module.exports = AppointmentService;
