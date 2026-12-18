const { z } = require('zod');

const updateSettingsSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'El nombre comercial debe tener al menos 2 caracteres.')
    .max(160)
    .optional(),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional(),
  phone: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional(),
  address: z
    .string()
    .trim()
    .max(255)
    .nullable()
    .optional(),
  businessHours: z
    .object({
      open: z.string().regex(/^\d{2}:\d{2}$/, 'Formato de hora inválido (HH:MM).'),
      close: z.string().regex(/^\d{2}:\d{2}$/, 'Formato de hora inválido (HH:MM).'),
    })
    .nullable()
    .optional(),
  workingDays: z
    .array(
      z.enum([
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday',
      ])
    )
    .max(7)
    .optional(),
  currency: z.literal('CRC').optional(),
  timezone: z.literal('America/Costa_Rica').optional(),
  reminderDays: z
    .array(z.number().int().min(1).max(90))
    .min(1, 'Configura al menos un día para recordatorios.')
    .max(10, 'Máximo 10 días configurables.')
    .optional(),
  reminderRepeatDays: z.number().int().min(1).max(60).optional(),
  notificationScheduleTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Formato de horario inválido (HH:MM).')
    .optional(),
  notificationPreferences: z
    .object({
      paymentReminders: z.boolean().optional(),
      upcomingAppointments: z.boolean().optional(),
      tomorrowAppointments: z.boolean().optional(),
      expenseAlerts: z.boolean().optional(),
    })
    .optional(),
  whatsappEnabled: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
});

module.exports = { updateSettingsSchema };
