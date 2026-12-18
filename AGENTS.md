# AGENTS.md — Reglas de Ingeniería y Gobernanza de Nury's Salon

Este documento define las reglas obligatorias para cualquier agente o desarrollador que trabaje en **Nury's Salon**.

## 1. Principio rector: Simplicidad para la administradora
- La aplicación está diseñada para una administradora sin perfil técnico que atiende clientas mientras gestiona su salón.
- Toda interfaz debe usar español natural, botones con texto claro, formularios cortos e inteligentes, y evitar la saturación de gráficos en el Dashboard.
- La complejidad técnica vive en el backend y la infraestructura, nunca en la experiencia diaria.

## 2. Reglas de base de datos e integridad financiera
1. **Motor:** MySQL 8 en puerto `3307` (Docker Compose en desarrollo) con usuario dedicado `nurys_app` (nunca `root` desde la app).
2. **Migraciones explícitas:** Todo cambio de esquema debe hacerse mediante archivos en `backend/src/database/migrations/`. Está **estrictamente prohibido** usar `sequelize.sync({ alter: true })` o `sequelize.sync({ force: true })`.
3. **Precisión monetaria:** Todos los montos de dinero deben usar `DECIMAL(12,2)`. Prohibido usar `FLOAT` o `DOUBLE` para dinero.
4. **Zona horaria:** Operación estandarizada en `America/Costa_Rica` (`-06:00`).
5. **Sin duplicación de ingresos:** `service_transactions.appointment_id` tiene restricción `UNIQUE` para impedir generar dos ingresos de una misma cita.
6. **Sin datos ficticios:** Los seeders solo cargan catálogos base (categorías y configuración inicial), nunca clientas, citas ni ventas inventadas.
7. **Eliminación lógica y auditoría:** Las entidades financieras (`service_transactions`, `payments`, `expenses`) y operativas clave (`clients`, `appointments`) usan eliminación lógica (`deleted_at`) y registran eventos en `activity_logs`.

## 3. Seguridad
- Las contraseñas se almacenan únicamente con `bcrypt` (12 rondas).
- Autenticación mediante JWT firmado; rutas protegidas con middleware `authenticate` y `requireRole`.
- Validación estricta de entradas con `zod` en todas las rutas.
- Nunca exponer secretos ni `.env` en el repositorio o en el frontend.

## 4. Gobernanza de Nury AI y Canal de Voz
- `AIService` está desacoplado del proveedor (`DeepSeekProvider` OpenAI-compatible con `DEEPSEEK_MODEL=deepseek-flash` + `AIFallbackService` determinístico local).
- Nury AI consulta únicamente datos reales mediante una lista blanca de 11 herramientas de solo lectura (`ai-tools.service.js`), aplicando minimización de PII (sin teléfonos, correos ni notas confidenciales hacia el proveedor externo).
- Nury AI y **Nury AI Voz** **no pueden** marcar pagos como realizados, eliminar registros, cancelar citas, cambiar precios ni enviar mensajes externos sin confirmación humana explícita (`POST /api/v1/voice/confirm` con `actionToken` único tras revisar tarjeta de resumen).
- La captura de voz es iniciada únicamente por la usuaria (`continuous = false`), sin grabación continua ni almacenamiento en disco de audio (`ephemeral_memory_only`).

## 5. Identidad Visual, Mobile-First y GitHub
- Paleta oficial **Black, Ivory & Red Beauty**: `#101010`, `#080808`, `#F5F1EC`, `#FFFFFF`, `#A92732`, `#791C26`, `#77716D`, `#E8E2DC`, con el logotipo oficial en `frontend/src/assets/brand/`.
- Diseño prioritario para móvil (`390x844`) y PWA sin almacenar datos financieros en caché offline.
- Control de versiones oficial en GitHub (`main`, `develop`, `feature/*`) validado por `.github/workflows/ci.yml` sin `.env`, respaldos, dumps SQL ni comprobantes privados.
