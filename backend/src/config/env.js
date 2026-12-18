const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

// Carga variables de backend/.env si existe
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Garantizar zona horaria de Costa Rica para el proceso Node.js
process.env.TZ = process.env.APP_TIMEZONE || 'America/Costa_Rica';

const boolFromEnv = (defaultVal = true) =>
  z
    .preprocess((val) => {
      if (val === undefined || val === null || val === '') return defaultVal;
      if (typeof val === 'boolean') return val;
      const str = String(val).trim().toLowerCase();
      return str !== 'false' && str !== '0' && str !== 'no';
    }, z.boolean())
    .default(defaultVal);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_TIMEZONE: z.string().min(1).default('America/Costa_Rica'),
  TRUST_PROXY: boolFromEnv(false),
  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3307),
  DB_NAME: z.string().min(1).default('nurys_salon'),
  DB_TEST_NAME: z.string().min(1).default('nurys_salon_test'),
  DB_USER: z.string().min(1).default('nurys_app'),
  DB_PASSWORD: z.string().min(1),
  DB_SSL: boolFromEnv(false),
  DB_SSL_REJECT_UNAUTHORIZED: boolFromEnv(true),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().min(1).default('12h'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  UPLOADS_DIR: z
    .string()
    .min(1)
    .default(path.resolve(__dirname, '../../uploads')),
  SCHEDULER_ENABLED: boolFromEnv(true),
  DEEPSEEK_API_KEY: z.string().optional().default(''),
  DEEPSEEK_MODEL: z.string().min(1).default('deepseek-flash'),
  DEEPSEEK_BASE_URL: z.string().min(1).default('https://api.deepseek.com'),
  AI_ENABLED: boolFromEnv(true),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  AI_MAX_TOKENS: z.coerce.number().int().min(100).max(2000).default(700),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Configuración de entorno inválida: ${formatted}`);
}

module.exports = parsed.data;
