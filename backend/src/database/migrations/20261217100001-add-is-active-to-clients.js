'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('clients', 'is_active', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      after: 'observations',
    });

    await queryInterface.addIndex('clients', ['is_active']);
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('clients', ['is_active']);
    await queryInterface.removeColumn('clients', 'is_active');
  },
};
