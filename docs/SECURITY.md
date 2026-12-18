# SECURITY.md — Política y Controles de Seguridad

## 1. Autenticación y Contraseñas
- Contraseñas cifradas con `bcrypt` (12 salt rounds); jamás se almacenan ni devuelven en texto plano.
- Registro inicial protegido: `POST /api/v1/auth/register-admin` solo permite crear la primera cuenta administradora cuando la tabla `users` está vacía (`403 Forbidden` en intentos posteriores).
- Sesiones mediante JSON Web Tokens (JWT) firmados con `JWT_SECRET` y expiración configurable (`12h` por defecto).
- Límite de tasa (`express-rate-limit`) en rutas de autenticación (`/api/v1/auth/login` y `register-admin`).

## 2. Autorización y Protección de Rutas
- Middleware `authenticate` valida token Bearer, verifica existencia y estado activo de la usuaria en MySQL.
- Middleware `requireRole('admin')` restringe cambios sensibles como la configuración del negocio.

## 3. Validación y Protección de Datos
- Validación estricta de esquemas con `zod` antes de ejecutar lógica de negocio.
- Consultas parametrizadas mediante Sequelize ORM para mitigar inyección SQL.
- Cabeceras de seguridad HTTP con `helmet` y política de `cors` restringida a `CORS_ORIGIN`.
- Manejo centralizado de errores que oculta trazas internas (`stack`) en producción.

## 4. Auditoría e Integridad
- Registro de eventos en `activity_logs` (inicio/cierre de sesión, creación de admin, cambios de configuración, operaciones financieras y respuestas a recordatorios).
- Eliminación lógica (`deleted_at`) en entidades financieras y operativas para preservar trazabilidad.
- El motor automático de recordatorios nunca modifica saldos ni registra pagos por sí mismo; las confirmaciones ("Sí, ya pagó") pasan obligatoriamente por `transactionService.registerPayment` y requieren usuario autenticado.
- Ejecución manual del ciclo de recordatorios (`POST /api/v1/reminders/run-now`) restringida a rol `admin`.

## 5. Gestión de Secretos y Seguridad de Nury AI
- Archivos `.env` excluidos en `.gitignore`; `DEEPSEEK_API_KEY` reside exclusivamente en el backend y nunca se envía al frontend ni a logs.
- Todas las rutas de `/api/v1/ai/*` están protegidas por `authenticate` y rate limiting (`60 req / 15 min`).
- **Minimización de PII:** antes de enviar contexto a DeepSeek, los nombres de clientas se minimizan (`"María Rodríguez"` → `"María R."`) y se excluyen teléfonos, correos electrónicos, notas personales, contraseñas y tokens.
- **Lista blanca de solo lectura:** Nury AI nunca ejecuta SQL arbitrario ni mutaciones de base de datos; cualquier herramienta fuera de la lista blanca es rechazada con `403`.
- **Retención controlada:** `ai_interactions` registra solo metadatos minimizados y respuestas acotadas.

## 5.1 Seguridad y Privacidad del Canal de Voz (`Nury AI Voz`)
- **Sin escucha continua:** `continuous = false`; el micrófono solo se activa por acción explícita de la administradora y se detiene al cerrar o cancelar.
- **Sin almacenamiento de grabaciones:** `/api/v1/voice/transcribe` utiliza `multer.memoryStorage()` (límite 5 MB y lista blanca de formatos MIME de audio), con política `ephemeral_memory_only` sin escribir audios en disco.
- **Autorización y anti-duplicación de acciones:** todas las rutas `/api/v1/voice/*` requieren JWT válido (`authenticate`) y `voiceLimiter` (`80 req / 15 min`); toda operación mutante (pagos, citas, clientas, gastos) prepara un `actionToken` temporal de un solo uso y solo se ejecuta tras confirmación explícita en `/api/v1/voice/confirm` (rechazando reintentos con `409 Conflict`).
- **PWA segura offline:** `sw.js` excluye explícitamente `/api/*` y orígenes externos; el estado offline impide simular confirmaciones financieras.

## 6. Producción, Archivos y Auditoría de Dependencias
- **Conexión MySQL en producción:** Soporte `DB_SSL=true` con verificación de certificado (`DB_SSL_REJECT_UNAUTHORIZED=true`).
- **Cabeceras y red:** `helmet`, `cors` por origen autorizado exacto, `trust proxy`, rate limiting global (`300 req / 15 min`), específico en `/auth` y `/ai`, y límites de JSON (`2mb`).
- **Comprobantes privados:** Se almacenan en `UPLOADS_DIR/receipts` (volumen persistente en producción), validando extensión + MIME type (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, máx. 5 MB) y servidos únicamente mediante descarga autenticada (sin URLs públicas permanentes).
- **Respaldos con cifrado autenticado (AES-256-GCM):** [backup-crypto.js](../scripts/backup-crypto.js) protege los respaldos de MySQL y comprobantes con `aes-256-gcm`, derivación `scrypt`, salt aleatorio de 16 bytes, IV único de 12 bytes, `authTag` de 16 bytes y cabecera autenticada `NSB1`. Toda alteración de 1 byte es rechazada criptográficamente; el hash `.sha256` se utiliza únicamente como control adicional de integridad de almacenamiento/transporte.
- **Auditoría npm (`npm audit --omit=dev`):**
  - Ver análisis completo por paquete, GHSA/CWE, impacto real y mitigaciones en [DEPENDENCY_AUDIT.md](DEPENDENCY_AUDIT.md) y los reportes JSON en `docs/audits/`.
  - Frontend: **0 vulnerabilidades**.
  - Backend: 12 alertas reportadas por `npm audit --omit=dev` en 4 árboles (`bcrypt`/`@mapbox/node-pre-gyp`/`tar` solo de instalación; `exceljs` usado solo para escritura/exportación; `zod@3.25.76` acotado por `express.json({ limit: '2mb' })` y `.max(...)` en todas las colecciones; `sequelize@6.37.8` → `uuid@8.3.2` solo v4 aleatorio), sin vulnerabilidades explotables en runtime. Se prohíbe `npm audit fix --force` para no provocar downgrades destructivos (`sequelize@3.30.0`, `exceljs@1.7.0`).
