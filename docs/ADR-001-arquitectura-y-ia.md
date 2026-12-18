# ADR-001: Arquitectura Tecnológica y Proveedores de IA

- **Estado:** Aceptado y en producción (Fase 4)
- **Fecha:** 2026-12-17

## Contexto
Nury's Salon requiere una plataforma web rápida, fácil de mantener y con una experiencia de usuario muy simple para la administradora, respaldada por una arquitectura profesional y una asistente inteligente (`Nury AI`).

## Decisión
1. **Frontend:** React + Vite + TypeScript + React Router + Axios + Tailwind CSS + Lucide Icons + Recharts.
2. **Backend:** Node.js + Express + Sequelize ORM + Zod + `bcrypt` + JWT + ExcelJS + PDFKit + Multer.
3. **Inteligencia Artificial (`AIService`):**
   - Proveedor inicial: **DeepSeek API** (`DeepSeekProvider`) mediante interfaz compatible con OpenAI (`/chat/completions`), configurable por variables de entorno (`DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL=https://api.deepseek.com`, `DEEPSEEK_MODEL=deepseek-flash`, `AI_ENABLED`, `AI_TIMEOUT_MS`, `AI_MAX_TOKENS`).
   - Desacoplamiento total: `AIService` orquesta contexto (`AIContextService`), herramientas de solo lectura (`ai-tools.service.js`), validación JSON con Zod (`AIResponseValidator`), caché por firma de datos y proveedor externo, permitiendo cambiar de proveedor sin tocar controladores ni frontend.
   - **Fallback determinístico (`AIFallbackService`):** si `DEEPSEEK_API_KEY` no está configurada, `AI_ENABLED=false`, ocurre timeout o llega una respuesta inválida, el backend genera automáticamente resúmenes y respuestas reales desde MySQL sin bloquear el Dashboard.
   - **Control de consumo:** `max_tokens` limitado (`AI_MAX_TOKENS=700`), caché por `(userId, fecha, firma_de_contexto)` y guardado contra peticiones duplicadas en el frontend.

## Consecuencias
- El Dashboard siempre carga sus indicadores reales de forma inmediata y recibe la bienvenida de Nury AI de manera asíncrona.
- La API Key de DeepSeek permanece exclusivamente en el backend.
