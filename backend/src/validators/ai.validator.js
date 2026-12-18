const { z } = require('zod');

const aiChatSchema = z.object({
  message: z
    .string({ required_error: 'Escribe tu pregunta para Nury AI.' })
    .trim()
    .min(2, 'Escribe una pregunta un poco más detallada.')
    .max(600, 'La pregunta no puede superar los 600 caracteres.'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().max(1000),
      })
    )
    .max(8)
    .optional()
    .default([]),
});

module.exports = { aiChatSchema };
