const { z } = require('zod');

const createCategorySchema = z.object({
  name: z
    .string({ required_error: 'Ingresa el nombre de la categoría.' })
    .trim()
    .min(2, 'El nombre de la categoría es muy corto.')
    .max(100),
  description: z.string().trim().max(255).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
});

const createServiceSchema = z.object({
  categoryId: z.coerce
    .number({ required_error: 'Selecciona una categoría.' })
    .int()
    .positive('Categoría inválida.'),
  name: z
    .string({ required_error: 'Ingresa el nombre del servicio.' })
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(150),
  description: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
  defaultPrice: z.coerce
    .number({ required_error: 'Ingresa el precio del servicio.' })
    .min(0, 'El precio no puede ser negativo.')
    .max(99999999.99),
  estimatedDurationMin: z.coerce
    .number({ required_error: 'Ingresa la duración estimada.' })
    .int()
    .min(5, 'La duración mínima es de 5 minutos.')
    .max(720, 'La duración máxima es de 12 horas.'),
  isActive: z.boolean().optional().default(true),
});

const updateServiceSchema = createServiceSchema.partial();

const toggleServiceStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'Indica el estado del servicio.' }),
});

module.exports = {
  createCategorySchema,
  createServiceSchema,
  updateServiceSchema,
  toggleServiceStatusSchema,
};
