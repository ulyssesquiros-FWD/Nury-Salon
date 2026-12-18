'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('ai_interactions', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      interaction_type: {
        type: Sequelize.ENUM('daily_summary', 'question', 'recommendation'),
        allowNull: false,
      },
      provider: {
        type: Sequelize.ENUM('deepseek', 'fallback'),
        allowNull: false,
      },
      prompt_text: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      response_text: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      context_snapshot: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      latency_ms: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('ai_interactions', ['user_id', 'created_at']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ai_interactions');
  },
};
