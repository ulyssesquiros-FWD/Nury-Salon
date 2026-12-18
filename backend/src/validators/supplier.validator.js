const { z } = require('zod');

const optionalStr = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null));

const createSupplierSchema = z.object({
  name: z
    .string({ required_error: 'Ingresa el nombre del proveedor.' })
    .trim()
    .min(2, 'El nombre del proveedor debe tener al menos 2 caracteres.')
    .max(150),
  phone: optionalStr(40),
  email: z
    .union([
      z.string().trim().toLowerCase().email('Correo electrónico inválido.').max(180),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' ? null : v ?? null)),
  description: optionalStr(255),
  notes: optionalStr(2000),
});

const updateSupplierSchema = createSupplierSchema.partial();

const toggleSupplierStatusSchema = z.object({
  isActive: z.boolean(),
});

module.exports = {
  createSupplierSchema,
  updateSupplierSchema,
  toggleSupplierStatusSchema,
};
