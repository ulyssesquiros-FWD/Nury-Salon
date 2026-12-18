const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const AiInteraction = sequelize.define(
  'AiInteraction',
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
    interactionType: {
      type: DataTypes.ENUM('daily_summary', 'question', 'recommendation'),
      allowNull: false,
      field: 'interaction_type',
    },
    provider: {
      type: DataTypes.ENUM('deepseek', 'fallback'),
      allowNull: false,
    },
    promptText: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'prompt_text',
    },
    responseText: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'response_text',
    },
    contextSnapshot: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'context_snapshot',
    },
    latencyMs: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      field: 'latency_ms',
    },
  },
  {
    tableName: 'ai_interactions',
    underscored: true,
  }
);

module.exports = AiInteraction;
