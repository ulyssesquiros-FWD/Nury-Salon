const { z } = require('zod');

const EXPENSE_CATEGORIES = [
  'hair_products',
  'dyes_color',
  'treatments',
  'nail_products',
  'disposables',
  'tools',
  'other',
];

const PAYMENT_METHODS = ['cash', 'sinpe_movil', 'bank_transfer', 'card', 'other'];

const expenseItemSchema = z.object({
  productName: z
    .string({ required_error: 'Ingresa el nombre del producto.' })
    .trim()
    .min(1, 'Ingresa el nombre del producto.')
    .max(160),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  description: z
    .string()
    .trim()
    .max(255)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
  quantity: z.coerce
    .number({ required_error: 'Ingresa la cantidad.' })
    .positive('La cantidad debe ser mayor a cero.')
    .max(99999),
  unit: z.string().trim().min(1).max(40).optional().default('unidad'),
  unitPrice: z.coerce
    .number({ required_error: 'Ingresa el precio unitario.' })
    .min(0, 'El precio no puede ser negativo.')
    .max(99999999.99),
});

const createExpenseSchema = z.object({
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  category: z.enum(EXPENSE_CATEGORIES, {
    required_error: 'Selecciona una categoría de gasto.',
  }),
  description: z
    .string({ required_error: 'Ingresa una descripción del gasto o compra.' })
    .trim()
    .min(2, 'La descripción es demasiado corta.')
    .max(255),
  purchaseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD).')
    .optional(),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    required_error: 'Selecciona un método de pago.',
  }),
  paymentStatus: z.enum(['paid', 'pending', 'partial']).optional().default('paid'),
  totalAmount: z.coerce.number().min(0).max(99999999.99).optional(),
  amountPaid: z.coerce.number().min(0).max(99999999.99).optional(),
  notes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null)),
  items: z.array(expenseItemSchema).max(100, 'Demasiados productos en un solo gasto.').optional().default([]),
});

const updateExpenseSchema = createExpenseSchema.partial();

const payExpenseSchema = z.object({
  amount: z.coerce.number().positive('El monto debe ser mayor a cero.').optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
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
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  createExpenseSchema,
  updateExpenseSchema,
  payExpenseSchema,
};
