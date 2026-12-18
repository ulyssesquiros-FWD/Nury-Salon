const { z } = require('zod');

const APPOINTMENT_STATUSES = [
  'scheduled',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
];

const createAppointmentSchema = z.object({
  clientId: z.coerce
    .number({ required_error: 'Selecciona una clienta.' })
    .int()
    .positive('Clienta inválida.'),
  appointmentDate: z
    .string({ required_error: 'Selecciona la fecha de la cita.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).'),
  startTime: z
    .string({ required_error: 'Selecciona la hora de inicio.' })
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM).'),
  serviceIds: z
    .array(z.coerce.number().int().positive())
    .min(1, 'Selecciona al menos un servicio para la cita.')
    .max(30, 'Demasiados servicios seleccionados.'),
  durationOverrideMin: z.coerce.number().int().min(5).max(720).optional().nullable(),
  notes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
});

const updateAppointmentSchema = createAppointmentSchema.partial();

const updateAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES, {
    required_error: 'Selecciona un estado válido para la cita.',
  }),
});

module.exports = {
  APPOINTMENT_STATUSES,
  createAppointmentSchema,
  updateAppointmentSchema,
  updateAppointmentStatusSchema,
};
