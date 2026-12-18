const { z } = require('zod');

const PAYMENT_METHODS = ['cash', 'sinpe_movil', 'bank_transfer', 'card', 'other'];

const transactionItemSchema = z.object({
  serviceId: z.coerce.number().int().positive().optional().nullable(),
  serviceNameSnapshot: z.string().trim().min(1).max(150).optional(),
  quantity: z.coerce.number().int().min(1).max(50).optional().default(1),
  unitPrice: z.coerce.number().min(0).max(99999999.99).optional(),
});

const createTransactionSchema = z.object({
  appointmentId: z.coerce.number().int().positive().optional().nullable(),
  clientId: z.coerce
    .number({ required_error: 'Selecciona una clienta.' })
    .int()
    .positive('Clienta inválida.'),
  serviceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).')
    .optional(),
  discount: z.coerce.number().min(0, 'El descuento no puede ser negativo.').optional().default(0),
  notes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
  items: z
    .array(transactionItemSchema)
    .min(1, 'Agrega al menos un servicio realizado.')
    .max(50, 'Demasiados servicios en una sola operación.'),
  initialPayment: z
    .object({
      amount: z.coerce.number().min(0).max(99999999.99),
      paymentMethod: z.enum(PAYMENT_METHODS, {
        required_error: 'Selecciona un método de pago válido.',
      }),
      paidAt: z.string().optional(),
      notes: z
        .string()
        .trim()
        .max(1000)
        .optional()
        .nullable()
        .transform((v) => (v === '' ? null : v ?? null)),
    })
    .optional()
    .nullable(),
});

const createPaymentSchema = z.object({
  transactionId: z.coerce
    .number({ required_error: 'Selecciona la operación pendiente.' })
    .int()
    .positive(),
  amount: z.coerce
    .number({ required_error: 'Ingresa el monto del pago.' })
    .positive('El monto del pago debe ser mayor a cero.')
    .max(99999999.99),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    required_error: 'Selecciona un método de pago.',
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

module.exports = {
  PAYMENT_METHODS,
  createTransactionSchema,
  createPaymentSchema,
};
