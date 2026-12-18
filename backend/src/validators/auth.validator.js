const { z } = require('zod');

const registerAdminSchema = z.object({
  fullName: z
    .string({ required_error: 'Ingresa el nombre completo.' })
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(150, 'El nombre es demasiado largo.'),
  email: z
    .string({ required_error: 'Ingresa un correo electrónico.' })
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido.')
    .max(180),
  password: z
    .string({ required_error: 'Ingresa una contraseña.' })
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(100),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Ingresa tu correo electrónico.' })
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido.'),
  password: z
    .string({ required_error: 'Ingresa tu contraseña.' })
    .min(1, 'Ingresa tu contraseña.'),
});

module.exports = {
  registerAdminSchema,
  loginSchema,
};
