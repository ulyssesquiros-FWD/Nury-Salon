const { z } = require('zod');
const { PAYMENT_METHODS } = require('./transaction.validator');

const confirmPaidSchema = z.object({
  amount: z.coerce
    .number({ required_error: 'Ingresa el monto recibido.' })
    .positive('El monto debe ser mayor a cero.')
    .max(99999999.99),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    required_error: 'Selecciona el método de pago.',
  }),
  paidAt: z.string().optional(),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
});

const confirmUnpaidSchema = z.object({
  nextFollowupDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).')
    .optional(),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
});

const postponeReminderSchema = z.object({
  nextFollowupDate: z
    .string({ required_error: 'Selecciona la nueva fecha de recordatorio.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).'),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
});

module.exports = {
  confirmPaidSchema,
  confirmUnpaidSchema,
  postponeReminderSchema,
};
