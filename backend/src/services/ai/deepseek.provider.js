const env = require('../../config/env');

class DeepSeekProvider {
  constructor(options = {}) {
    this.apiKey = options.apiKey !== undefined ? options.apiKey : env.DEEPSEEK_API_KEY;
    this.baseUrl = (options.baseUrl || env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(
      /\/+$/,
      ''
    );
    this.model = options.model || env.DEEPSEEK_MODEL || 'deepseek-flash';
    this.timeoutMs = Number(options.timeoutMs || env.AI_TIMEOUT_MS || 15000);
    this.maxTokens = Number(options.maxTokens || env.AI_MAX_TOKENS || 700);
    this.enabled = options.enabled !== undefined ? options.enabled : env.AI_ENABLED;
    this.fetchImpl = options.fetchImpl || global.fetch;
  }

  isConfigured() {
    return Boolean(this.enabled && this.apiKey && String(this.apiKey).trim().length > 0);
  }

  async completeJson({ systemPrompt, userPrompt, history = [] }) {
    if (!this.isConfigured()) {
      throw new Error('DeepSeek API Key no configurada o IA deshabilitada.');
    }
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('Cliente fetch no disponible en el entorno.');
    }

    const endpoint = `${this.baseUrl}/chat/completions`;
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-6).map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.content || '').slice(0, 500),
      })),
      { role: 'user', content: userPrompt },
    ];

    const body = JSON.stringify({
      model: this.model,
      messages,
      max_tokens: this.maxTokens,
      temperature: 0.3,
      stream: false,
      response_format: { type: 'json_object' },
    });

    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body,
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (!response.ok) {
          const isRetryable = response.status === 429 || response.status >= 500;
          lastError = new Error(`DeepSeek respondió con estado HTTP ${response.status}.`);
          if (isRetryable && attempt === 0) {
            continue;
          }
          throw lastError;
        }

        const data = await response.json();
        const content = data?.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error('DeepSeek devolvió una respuesta sin contenido.');
        }

        return {
          content,
          usage: data?.usage || null,
          model: data?.model || this.model,
        };
      } catch (err) {
        lastError = err;
        const isTimeoutOrAbort = err.name === 'TimeoutError' || err.name === 'AbortError';
        if (isTimeoutOrAbort || attempt === 1) {
          throw lastError;
        }
      }
    }

    throw lastError || new Error('Error al comunicarse con DeepSeek.');
  }
}

module.exports = { DeepSeekProvider };
