const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { registerAdminSchema, loginSchema } = require('../validators/auth.validator');
const env = require('../config/env');

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    message: 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.',
  },
});

router.get('/setup-status', authController.setupStatus);
router.post(
  '/register-admin',
  authLimiter,
  validate(registerAdminSchema),
  authController.registerAdmin
);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.get('/me', authenticate, authController.me);
router.post('/logout', authenticate, authController.logout);

module.exports = router;
