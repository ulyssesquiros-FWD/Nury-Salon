# ADR-006: Asistente de Voz Bidireccional, Identidad Black/Ivory/Red, Mobile-First y GitHub

- **Estado:** Aceptado y aplicado
- **Fecha:** 2026-12-18

## Contexto
Nury's Salon evoluciona hacia un uso prioritario desde teléfono celular mientras la administradora atiende a sus clientas, incorporando la identidad visual oficial (**Black, Ivory & Red Beauty**), instalación PWA, un asistente de voz bidireccional (**Nury AI Voz**) y control formal del código fuente en GitHub (`https://github.com/ulyssesquiros-FWD/Nury-Salon.git`).

## Decisión
1. **Identidad Oficial y Recursos de Marca (`frontend/src/assets/brand/`):**
   - Se conserva intacta la ilustración original del rostro femenino en negro, blanco y rojo (`logo-original.jpg`, `logo-welcome.jpg`), derivando `logo-square.png`, `logo-horizontal.png`, `favicon.png` e iconos PWA (`192x192`, `512x512`) sin deformaciones sobre `#080808`.
   - Paleta unificada: Negro carbón `#101010`, Negro profundo `#080808`, Marfil `#F5F1EC`, Blanco `#FFFFFF`, Rojo `#A92732` / `#791C26`, Gris texto `#77716D`, Gris claro `#E8E2DC`.
2. **Arquitectura Mobile-First y PWA:**
   - Navegación inferior en móvil con 5 accesos (`Inicio`, `Agenda`, botón central elevado `Nury Voz`, `Clientas`, `Finanzas`) y botón flotante / barra lateral en escritorio.
   - `manifest.json` y `sw.js` con caché exclusivo de recursos estáticos del shell; **prohibido** almacenar respuestas de `/api/*`, tokens JWT o transacciones financieras en caché ni confirmar operaciones offline.
3. **Proveedores Desacoplados de Voz (STT y TTS):**
   - **Reconocimiento (STT):** `WebSpeechRecognitionProvider` (`es-CR` con fallback `es-ES`, `continuous = false`) como proveedor principal en navegador compatible; `VoiceSTTProvider` en backend (`multer.memoryStorage()`, máx. 5 MB, MIME whitelist, **retención efímera únicamente en memoria**) como ruta alternativa opcional si `VOICE_STT_URL` / `VOICE_STT_API_KEY` están configurados; y entrada manual en texto siempre disponible si el navegador no soporta dictado.
   - **Síntesis (TTS):** `BrowserTextToSpeechProvider` (`window.speechSynthesis`) priorizando voces en español (`es-CR`, `es-MX`, `es-419`, `es-ES`), velocidad configurable (`0.9x`–`1.15x`), silencio manual e interrupción inmediata (`speechSynthesis.cancel()`).
4. **Flujo Seguro de Confirmación Humana:**
   - Audio / texto → `POST /api/v1/voice/interpret` → consulta de contexto o preparación de `pendingAction` con token único (`actionToken`, TTL 10 min) → tarjeta visual + lectura hablada → confirmación explícita del usuario (`POST /api/v1/voice/confirm`) o corrección/cancelación (`POST /api/v1/voice/cancel`).
   - Si varias clientas coinciden con el nombre dictado (ej. dos "María"), el motor detiene la preparación y exige selección explícita (`status: 'disambiguation'`).
   - `confirmPendingAction` consume el `actionToken` una sola vez (`409` en reintentos duplicados) y delega exclusivamente en los servicios reales (`transactionService`, `appointmentService`, `clientService`, `expenseService`).
5. **Estrategia GitHub y CI:**
   - Ramas `main` (estable), `develop` (integración) y ramas `feature/*` (`feature/brand-identity`, `feature/voice-assistant`, `feature/mobile-first`).
   - `.github/workflows/ci.yml` ejecuta verificación de secretos/archivos prohibidos, migraciones + `npm test` sobre MySQL 8 sin clave real de DeepSeek y build de frontend en cada `push`/`pull_request` sin despliegue automático a producción.

## Consecuencias
- La administradora puede consultar u operar el salón con una sola mano desde el teléfono o por voz sin sacrificar precisión monetaria ni control humano.
- Ningún audio de voz se guarda en disco ni el micrófono queda abierto de manera continua.
