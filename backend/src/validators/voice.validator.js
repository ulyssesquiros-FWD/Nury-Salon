const { z } = require('zod');

const interpretVoiceSchema = z.object({
  transcript: z
    .string({ required_error: 'Escribe o dicta un mensaje para Nury AI.' })
    .trim()
    .min(1, 'El mensaje no puede estar vacío.')
    .max(500, 'El dictado es demasiado largo (máximo 500 caracteres).'),
  sessionId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default('default'),
  selectedClientId: z.coerce.number().int().positive().optional(),
});

const confirmVoiceActionSchema = z.object({
  actionToken: z
    .string({ required_error: 'Falta el token de confirmación.' })
    .trim()
    .min(10, 'Token de confirmación inválido.')
    .max(100),
  overrides: z
    .object({
      amount: z.coerce.number().positive().max(99999999.99).optional(),
      paymentMethod: z.enum(['cash', 'sinpe_movil', 'bank_transfer', 'card', 'other']).optional(),
      appointmentDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      startTime: z
        .string()
        .regex(/^\d{2}:\d{2}(:\d{2})?$/)
        .optional(),
      clientId: z.coerce.number().int().positive().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .optional(),
});

const cancelVoiceActionSchema = z.object({
  actionToken: z
    .string()
    .trim()
    .max(100)
    .optional(),
  sessionId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default('default'),
});

module.exports = {
  interpretVoiceSchema,
  confirmVoiceActionSchema,
  cancelVoiceActionSchema,
};
