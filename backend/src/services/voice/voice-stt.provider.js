const env = require('../../config/env');

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB máximo (~45 s de audio comprimido)
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
]);

class VoiceSTTProvider {
  constructor() {
    this.url = process.env.VOICE_STT_URL || '';
    this.apiKey = process.env.VOICE_STT_API_KEY || '';
    this.model = process.env.VOICE_STT_MODEL || 'whisper-1';
    this.timeoutMs = Number(process.env.VOICE_STT_TIMEOUT_MS || env.AI_TIMEOUT_MS || 15000);
  }

  isBackendConfigured() {
    return Boolean(this.url && this.apiKey);
  }

  getCapabilities() {
    return {
      webSpeechPreferred: true,
      backendSttConfigured: this.isBackendConfigured(),
      languages: ['es-CR', 'es-ES'],
      maxAudioBytes: MAX_AUDIO_BYTES,
      maxDurationSec: 45,
      retentionPolicy: 'ephemeral_memory_only',
    };
  }

  /**
   * Transcribe un buffer de audio en memoria sin persistirlo en disco.
   * Solo envía audio al proveedor si está configurado explícitamente y el usuario autorizó.
   */
  async transcribeBuffer({ buffer, mimetype, originalname = 'audio.webm', language = 'es' }) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      const err = new Error('No se recibió contenido de audio para transcribir.');
      err.statusCode = 400;
      throw err;
    }

    if (buffer.length > MAX_AUDIO_BYTES) {
      const err = new Error('El audio supera el límite permitido de 5 MB.');
      err.statusCode = 400;
      throw err;
    }

    const baseMime = String(mimetype || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      const err = new Error('Formato de audio no compatible.');
      err.statusCode = 400;
      throw err;
    }

    if (!this.isBackendConfigured()) {
      const err = new Error(
        'La transcripción en servidor no está configurada. Usa el dictado del navegador o escribe tu consulta.'
      );
      err.statusCode = 501;
      throw err;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const formData = new FormData();
      const blob = new Blob([buffer], { type: baseMime });
      formData.append('file', blob, originalname);
      formData.append('model', this.model);
      formData.append('language', language);

      const response = await fetch(this.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Proveedor STT respondió con estado ${response.status}.`);
      }

      const data = await response.json();
      const text = String(data?.text || '').trim();
      if (!text) {
        throw new Error('No se pudo reconocer voz clara en el audio.');
      }

      return {
        transcript: text,
        provider: 'backend_stt',
        language,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = {
  VoiceSTTProvider,
  MAX_AUDIO_BYTES,
  ALLOWED_AUDIO_MIMES,
};
