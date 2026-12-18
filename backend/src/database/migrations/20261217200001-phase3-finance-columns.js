'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('expense_items', 'unit', {
      type: Sequelize.STRING(40),
      allowNull: false,
      defaultValue: 'unidad',
      after: 'quantity',
    });

    await queryInterface.addColumn('suppliers', 'description', {
      type: Sequelize.STRING(255),
      allowNull: true,
      after: 'email',
    });

    await queryInterface.addColumn('expenses', 'paid_at', {
      type: Sequelize.DATE,
      allowNull: true,
      after: 'payment_status',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('expenses', 'paid_at');
    await queryInterface.removeColumn('suppliers', 'description');
    await queryInterface.removeColumn('expense_items', 'unit');
  },
};
