const env = require('../src/config/env');
const { DeepSeekProvider } = require('../src/services/ai/deepseek.provider');
const { validateChatResponse } = require('../src/services/ai/ai-response.validator');

async function main() {
  const provider = new DeepSeekProvider();

  console.log('=== Verificación de Configuración Nury AI (DeepSeek) ===');
  console.log(`AI_ENABLED: ${env.AI_ENABLED}`);
  console.log(`DEEPSEEK_BASE_URL: ${env.DEEPSEEK_BASE_URL}`);
  console.log(`DEEPSEEK_MODEL: ${env.DEEPSEEK_MODEL}`);
  console.log(`AI_TIMEOUT_MS: ${env.AI_TIMEOUT_MS} ms`);
  console.log(`AI_MAX_TOKENS: ${env.AI_MAX_TOKENS}`);
  console.log(`DEEPSEEK_API_KEY configurada: ${provider.isConfigured() ? 'SÍ (oculta)' : 'NO'}`);

  if (!provider.isConfigured()) {
    console.log(
      '\n[ESTADO] PENDIENTE DE VALIDACIÓN EN VIVO: No hay DEEPSEEK_API_KEY configurada en este entorno.'
    );
    console.log(
      '[FALLBACK] El sistema responde automáticamente mediante AIFallbackService con datos reales de MySQL.'
    );
    if (process.argv.includes('--strict')) {
      process.exit(1);
    }
    return;
  }

  const startedAt = Date.now();
  try {
    const result = await provider.completeJson({
      systemPrompt:
        'Responde únicamente con un objeto JSON válido con las claves {"answer": string, "highlights": string[], "suggestedAction": null}.',
      userPrompt:
        'Confirma en español breve que la conexión de Nury AI para Nury\'s Salon está operativa.',
    });

    const validated = validateChatResponse(result.content);
    const latencyMs = Date.now() - startedAt;

    console.log('\n[OK] Conexión real con DeepSeek verificada exitosamente.');
    console.log(`Modelo efectivo: ${result.model}`);
    console.log(`Latencia: ${latencyMs} ms`);
    if (result.usage) {
      console.log(
        `Tokens consumidos: prompt=${result.usage.prompt_tokens ?? '?'}, completion=${
          result.usage.completion_tokens ?? '?'
        }, total=${result.usage.total_tokens ?? '?'}`
      );
    }
    console.log(`Respuesta validada: ${validated.answer}`);
  } catch (err) {
    console.error('\n[ERROR] Falló la prueba en vivo contra DeepSeek:', err.message);
    console.log('[FALLBACK] Nury AI activará AIFallbackService automáticamente ante este fallo.');
    process.exit(1);
  }
}

main();
