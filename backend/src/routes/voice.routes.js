const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth.middleware');
const { validateBody } = require('../middleware/validate.middleware');
const {
  interpretVoiceSchema,
  confirmVoiceActionSchema,
  cancelVoiceActionSchema,
} = require('../validators/voice.validator');
const {
  getCapabilities,
  transcribeAudio,
  interpretVoice,
  confirmVoiceAction,
  cancelVoiceAction,
} = require('../controllers/voice.controller');
const { MAX_AUDIO_BYTES } = require('../services/voice/voice-stt.provider');

const router = Router();

const voiceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    message: 'Demasiadas consultas de voz en pocos minutos. Intenta de nuevo en un momento.',
  },
});

// Almacenamiento exclusivo en memoria (jamás guarda grabaciones de voz en disco)
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
  },
});

router.use(authenticate);
router.use(voiceLimiter);

router.get('/capabilities', getCapabilities);
router.post('/transcribe', audioUpload.single('audio'), transcribeAudio);
router.post('/interpret', validateBody(interpretVoiceSchema), interpretVoice);
router.post('/confirm', validateBody(confirmVoiceActionSchema), confirmVoiceAction);
router.post('/cancel', validateBody(cancelVoiceActionSchema), cancelVoiceAction);

module.exports = router;
