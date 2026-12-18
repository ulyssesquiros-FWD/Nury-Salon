const { z } = require('zod');

const updateNotificationStatusSchema = z.object({
  status: z.enum(['new', 'seen', 'resolved', 'postponed'], {
    required_error: 'Estado de notificación inválido.',
  }),
  postponedUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).')
    .optional()
    .nullable(),
});

module.exports = { updateNotificationStatusSchema };
