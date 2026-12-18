const { z } = require('zod');

const dailySummarySchema = z.object({
  welcomeMessage: z.string().trim().min(10).max(1200),
  todayHighlights: z.array(z.string().trim().min(2).max(240)).max(5).default([]),
  tomorrowSummary: z.string().trim().min(4).max(500).default(''),
  recommendations: z.array(z.string().trim().min(4).max(240)).max(4).default([]),
});

const chatResponseSchema = z.object({
  answer: z.string().trim().min(4).max(1500),
  highlights: z.array(z.string().trim().min(2).max(240)).max(4).optional().default([]),
  suggestedAction: z.string().trim().max(240).nullable().optional().default(null),
});

function extractJsonObject(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') {
    throw new Error('Respuesta vacía del proveedor de IA.');
  }

  let cleaned = rawContent.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('El contenido JSON de la IA no es un objeto válido.');
  }
  return parsed;
}

function validateDailySummaryResponse(rawContent) {
  const json = extractJsonObject(rawContent);
  return dailySummarySchema.parse(json);
}

function validateChatResponse(rawContent) {
  const json = extractJsonObject(rawContent);
  return chatResponseSchema.parse(json);
}

module.exports = {
  validateDailySummaryResponse,
  validateChatResponse,
};
