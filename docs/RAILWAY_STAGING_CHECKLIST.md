# Checklist de Despliegue Staging en Railway — Nury's Salon

> **Estado:** Preparado en archivos ([backend/railway.json](../backend/railway.json), [frontend/railway.json](../frontend/railway.json), [docker-compose.staging.yml](../docker-compose.staging.yml) y [.env.staging.example](../.env.staging.example)). **Sin servicios contratados ni creados todavía.**

---

## 1. Reglas Estrictas de Staging
1. **Aislamiento total:** Base de datos `nurys_salon_staging` exclusiva de staging; nunca conectar a la base de producción ni copiar respaldos con clientas reales.
2. **Solo datos ficticios:** Usar únicamente el seeder base (6 categorías + `business_settings` inicial) y registros de prueba sintéticos.
3. **WhatsApp desactivado:** Mantener `whatsapp_enabled=false` en `business_settings` y no configurar credenciales reales de Meta/WhatsApp en staging.
4. **Scheduler único:** `SCHEDULER_ENABLED=true` en **1 sola réplica** de `backend-staging`.
5. **Sin DNS personalizado requerido inicialmente:** Usar el subdominio TLS automático `*.up.railway.app` de Railway hasta autorizar el dominio definitivo en producción.

---

## 2. Servicios a Crear en el Environment `staging` de Railway

| Servicio | Origen / Root Directory | Config File | Red y Volumen |
| --- | --- | --- | --- |
| **`mysql-staging`** | Plugin oficial MySQL 8 de Railway | N/A | Red privada interna (`mysql-staging.railway.internal`), base `nurys_salon_staging`, usuario dedicado `nurys_app` (no usar `root` en la app), volumen persistente `/var/lib/mysql`. |
| **`backend-staging`** | Repo `/backend` | [backend/railway.json](../backend/railway.json) | **1 réplica** (`SCHEDULER_ENABLED=true`), Volume persistente `uploads-staging` montado en `/app/uploads`, `UPLOADS_DIR=/app/uploads`. |
| **`frontend-staging`** | Repo `/frontend` | [frontend/railway.json](../frontend/railway.json) | Build arg `VITE_API_BASE_URL=https://<backend-staging>.up.railway.app/api/v1`, `PORT=80`. |

---

## 3. Variables de Entorno Requeridas para `backend-staging`
```env
NODE_ENV=production
PORT=4000
APP_TIMEZONE=America/Costa_Rica
TRUST_PROXY=true

DB_HOST=${{MySQL.MYSQLHOST}}
DB_PORT=${{MySQL.MYSQLPORT}}
DB_NAME=nurys_salon_staging
DB_USER=nurys_app
DB_PASSWORD=<password_dedicada_staging>
DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=true

JWT_SECRET=<secreto_staging_64_hex>
JWT_EXPIRES_IN=12h
CORS_ORIGIN=https://<frontend-staging>.up.railway.app

UPLOADS_DIR=/app/uploads
SCHEDULER_ENABLED=true

DEEPSEEK_API_KEY=<clave_deepseek_staging_opcional>
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
AI_ENABLED=true
AI_TIMEOUT_MS=15000
AI_MAX_TOKENS=700
```
*(Nota: en red privada Railway `*.railway.internal`, el tráfico permanece dentro de la VPC privada; si se usa host público de MySQL, activar `DB_SSL=true`.)*

---

## 4. Secuencia Controlada de Inicialización (Una Sola Vez)
1. **Migraciones explícitas** (nunca `sequelize.sync`):
   ```bash
   npm run db:migrate
   ```
2. **Seeder autorizado** (solo [20261217000001-base-catalog.js](../backend/src/database/seeders/20261217000001-base-catalog.js): 6 categorías + configuración vacía):
   ```bash
   npm run db:seed
   ```
3. **Verificación estricta de DeepSeek** (tras ingresar `DEEPSEEK_API_KEY` en Railway Variables):
   ```bash
   npm run verify:deepseek -- --strict
   ```
4. **Healthcheck y primera cuenta administradora de staging:**
   - Verificar `GET https://<backend-staging>.up.railway.app/api/v1/health` → `ok: true`, `database: "connected"`, `timezone: "America/Costa_Rica"`.
   - Crear cuenta administradora de prueba desde la interfaz o `POST /api/v1/auth/register-admin` (el endpoint se bloquea automáticamente tras registrar la primera administradora).
   - Confirmar en logs que `node-cron` ejecuta con `GET_LOCK`/`RELEASE_LOCK` sin duplicados y que `whatsapp_enabled` figura `false`.
