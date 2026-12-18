'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    const categories = [
      { name: 'Cabello', description: 'Cortes, lavados, secado y estilizado', sort_order: 1 },
      { name: 'Uñas', description: 'Manicure, pedicure y sistemas de uñas', sort_order: 2 },
      { name: 'Tratamientos', description: 'Hidrataciones, keratina y reparación capilar', sort_order: 3 },
      { name: 'Coloración', description: 'Tintes, mechas, balayage y retoques', sort_order: 4 },
      { name: 'Peinados', description: 'Peinados sociales, novias y eventos', sort_order: 5 },
      { name: 'Otros', description: 'Cejas, pestañas y servicios adicionales', sort_order: 6 },
    ];

    const [existingCats] = await queryInterface.sequelize.query(
      'SELECT name FROM service_categories'
    );
    const existingNames = new Set(existingCats.map((c) => c.name));

    const toInsert = categories
      .filter((c) => !existingNames.has(c.name))
      .map((c) => ({
        ...c,
        is_active: true,
        created_at: now,
        updated_at: now,
      }));

    if (toInsert.length > 0) {
      await queryInterface.bulkInsert('service_categories', toInsert);
    }

    const [existingSettings] = await queryInterface.sequelize.query(
      'SELECT id FROM business_settings LIMIT 1'
    );

    if (existingSettings.length === 0) {
      await queryInterface.bulkInsert('business_settings', [
        {
          business_name: "Nury's Salon",
          currency: 'CRC',
          timezone: 'America/Costa_Rica',
          business_hours: JSON.stringify({ open: '08:00', close: '18:00' }),
          working_days: JSON.stringify(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']),
          reminder_days: JSON.stringify([1, 3, 7]),
          reminder_repeat_days: 7,
          whatsapp_enabled: false,
          onboarding_completed: false,
          created_at: now,
          updated_at: now,
        },
      ]);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('service_categories', {
      name: ['Cabello', 'Uñas', 'Tratamientos', 'Coloración', 'Peinados', 'Otros'],
    });
    await queryInterface.bulkDelete('business_settings', {
      business_name: "Nury's Salon",
    });
  },
};
