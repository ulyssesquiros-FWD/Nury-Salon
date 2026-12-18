const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const aiController = require('../controllers/ai.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { aiChatSchema } = require('../validators/ai.validator');
const env = require('../config/env');

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    message: 'Has realizado muchas consultas seguidas a Nury AI. Espera un momento.',
  },
});

router.use(authenticate);
router.use(aiLimiter);

router.get('/daily-summary', aiController.getDailySummary);
router.get('/tomorrow-summary', aiController.getTomorrowSummary);
router.post('/chat', validate(aiChatSchema), aiController.chat);
router.get('/history', aiController.history);

module.exports = router;
