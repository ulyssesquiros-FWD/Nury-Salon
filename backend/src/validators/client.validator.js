const { z } = require('zod');

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .nullable()
  .transform((v) => (v === '' ? null : v ?? null));

const createClientSchema = z.object({
  fullName: z
    .string({ required_error: 'Ingresa el nombre completo de la clienta.' })
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(160),
  phone: z
    .string({ required_error: 'Ingresa el número de teléfono.' })
    .trim()
    .min(7, 'El teléfono debe tener al menos 7 caracteres.')
    .max(40),
  email: z
    .union([
      z.string().trim().toLowerCase().email('El correo electrónico no es válido.').max(180),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' ? null : v ?? null)),
  birthDate: z
    .union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' ? null : v ?? null)),
  registeredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha de registro inválido.')
    .optional(),
  personalNotes: optionalText,
  servicePreferences: optionalText,
  observations: optionalText,
});

const updateClientSchema = createClientSchema.partial();

const toggleClientStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'Indica si la clienta debe quedar activa o inactiva.' }),
});

module.exports = {
  createClientSchema,
  updateClientSchema,
  toggleClientStatusSchema,
};
