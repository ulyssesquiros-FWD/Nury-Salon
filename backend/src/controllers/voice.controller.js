const { VoiceService } = require('../services/voice/voice.service');
const { VoiceSTTProvider } = require('../services/voice/voice-stt.provider');
const { aiService } = require('../services/ai/ai.service');

const sttProvider = new VoiceSTTProvider();
const voiceService = new VoiceService({ aiService });

async function getCapabilities(req, res, next) {
  try {
    res.json({
      ok: true,
      capabilities: sttProvider.getCapabilities(),
    });
  } catch (err) {
    next(err);
  }
}

async function transcribeAudio(req, res, next) {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({
        ok: false,
        message: 'Adjunta un archivo de audio válido para transcribir.',
      });
    }

    const result = await sttProvider.transcribeBuffer({
      buffer: file.buffer,
      mimetype: file.mimetype,
      originalname: file.originalname,
      language: 'es',
    });

    res.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ ok: false, message: err.message });
    }
    next(err);
  }
}

async function interpretVoice(req, res, next) {
  try {
    const data = await voiceService.processUtterance(req.user, req.body);
    res.json({
      ok: true,
      ...data,
    });
  } catch (err) {
    next(err);
  }
}

async function confirmVoiceAction(req, res, next) {
  try {
    const data = await voiceService.confirmPendingAction(req.user, req.body, req.ip);
    res.json({
      ok: true,
      ...data,
    });
  } catch (err) {
    next(err);
  }
}

async function cancelVoiceAction(req, res, next) {
  try {
    const data = voiceService.cancelPendingAction(req.user, req.body);
    res.json({
      ok: true,
      ...data,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  voiceService,
  getCapabilities,
  transcribeAudio,
  interpretVoice,
  confirmVoiceAction,
  cancelVoiceAction,
};
