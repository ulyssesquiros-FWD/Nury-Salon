const { Sequelize } = require('sequelize');
const env = require('./env');
const dbConfigs = require('./database');

const currentConfig = dbConfigs[env.NODE_ENV] || dbConfigs.development;

// Instancia centralizada de Sequelize.
// NUNCA usar sequelize.sync({ alter: true }) ni sequelize.sync({ force: true }).
const sequelize = new Sequelize(
  currentConfig.database,
  currentConfig.username,
  currentConfig.password,
  currentConfig
);

module.exports = sequelize;
