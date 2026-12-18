# Arquitectura Railway, Staging y Control de Costos — Nury's Salon

Este documento define la arquitectura objetivo en **Railway** para Staging y Producción, el control estricto del `scheduler` único, la configuración de `DEEPSEEK_API_KEY` y la estimación mensual en USD.

> **Estado:** Diseño y preparación completados. **No se han contratado servicios ni generado gastos.**

---

## 1. Arquitectura Propuesta en Railway

```text
Internet (HTTPS / TLS automático)
   │
   ├──► Servicio 1: frontend (Nginx / React Vite SPA)
   │       └─ VITE_API_BASE_URL=https://api.tudominio.com/api/v1
   │
   └──► Servicio 2: backend (Node.js 24 + Express, 1 réplica)
           ├─ SCHEDULER_ENABLED=true  (único ejecutor de node-cron)
           ├─ Volumen persistente montado en /app/uploads (comprobantes)
           ├─ Red privada Railway ──► Servicio 3: MySQL 8 (nurys_salon)
           └─ HTTPS saliente ───────► DeepSeek API (api.deepseek.com)
```

### Regla crítica del Scheduler (`node-cron`)
- **Con 1 réplica de `backend` (configuración inicial recomendada):** `SCHEDULER_ENABLED=true` en esa única réplica. El motor usa además mutex en memoria, bloqueo MySQL (`GET_LOCK`/`RELEASE_LOCK` en conexión dedicada) y `dedup_key` único.
- **Si en el futuro se escala `backend` a 2+ réplicas:**
  1. Configurar `SCHEDULER_ENABLED=false` en el servicio web `backend` (API).
  2. Crear un servicio adicional **worker** con la misma imagen `backend/Dockerfile`, comando `node src/jobs/worker.js` (o instancia dedicada con `SCHEDULER_ENABLED=true` y 1 sola réplica).
  - **Nunca** dejar `SCHEDULER_ENABLED=true` con `replicas > 1` sin un worker único.

### Red privada y Almacenamiento
- **Red privada:** `backend` se conecta a `MySQL` mediante `${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}` (red interna privada de Railway, sin exponer tráfico público ni pagar egress interno). Si se conecta por proxy público o DB externa, activar `DB_SSL=true` y `DB_SSL_REJECT_UNAUTHORIZED=true`.
- **Comprobantes:** montar un **Railway Volume** en `/app/uploads` y configurar `UPLOADS_DIR=/app/uploads`. Nunca dejar comprobantes en disco efímero del contenedor.

---

## 2. Configuración de Staging en Railway (Sin Datos Reales)

Antes de producción, se crea un **Environment `staging`** aislado dentro del proyecto de Railway (o proyecto separado):

| Componente Staging | Configuración |
| --- | --- |
| **Base de datos** | Servicio MySQL 8 independiente (`nurys_salon_staging`), nunca compartida con producción. |
| **TLS** | HTTPS automático de Railway (`*.up.railway.app`); `DB_SSL=true` si la conexión sale por red pública. |
| **Volumen** | Volumen dedicado `uploads-staging` montado en `/app/uploads`. |
| **Migraciones** | Paso de release único (`npx sequelize-cli db:migrate` y `npx sequelize-cli db:seed:all`). |
| **Datos** | Exclusivamente catálogo base y datos ficticios creados para pruebas QA. **Prohibido** copiar clientas, teléfonos o finanzas reales a staging. |
| **Scheduler** | `SCHEDULER_ENABLED=true` en 1 réplica de staging para validar corridas reales en `America/Costa_Rica`. |
| **DeepSeek** | `DEEPSEEK_API_KEY` de prueba con límite de gasto bajo (o vacío para probar fallback). |

---

## 3. Alternativas: Railway Hobby vs. Railway Pro

### Tarifas Públicas Confirmadas de Railway (USD)
- **Plan Hobby:** **\$5 / mes** (incluye **\$5** en créditos de consumo mensual). Límites: hasta 48 vCPU / 48 GB RAM por servicio, volúmenes de hasta 5 GB por defecto.
- **Plan Pro:** **\$20 / mes** (incluye **\$20** en créditos de consumo mensual). Límites mayores para equipos y cargas intensivas.
- **Tarifas de uso medido (confirmadas):**
  - vCPU: **\$20 / vCPU-mes** (aprox. `\$0.000463 / vCPU-min`)
  - RAM: **\$10 / GB-mes** (aprox. `\$0.000231 / GB-min`)
  - Volumen persistente: **\$0.15 / GB-mes**
  - Tráfico saliente (Egress): **\$0.05 / GB**

### Tarifas Públicas Confirmadas de DeepSeek (`deepseek-flash`)
- **Horario Off-Peak:** Input (cache miss) **\$0.15 / 1M tokens**, Input (cache hit) **\$0.003 / 1M tokens**, Output **\$0.60 / 1M tokens**.
- **Horario Peak** (Lun–Vie 01:00–04:00 UTC y 06:00–10:00 UTC): exactamente **2x** (Input miss \$0.30 / 1M, Output \$1.20 / 1M).
*(Nota: en Costa Rica `-06:00`, las horas de la tarde/noche suelen caer en Off-Peak, y la madrugada local 00:00–04:00 AM en Peak).*

---

## 4. Estimación Mensual Detallada de Costos (USD)

Para un salón de belleza individual (1–3 usuarias concurrentes, ~5–20 citas diarias):

| Concepto | Tipo de dato | Alternativa 1: **Railway Hobby** | Alternativa 2: **Railway Pro** |
| --- | --- | --- | --- |
| **Suscripción base (crédito incluido)** | Confirmado | **\$5.00** (cubre los primeros \$5 de uso) | **\$20.00** (cubre los primeros \$20 de uso) |
| **Backend Node.js** (~0.08 vCPU prom., ~180 MB RAM) | Estimado | ~\$3.40 | ~\$3.40 |
| **Frontend Nginx** (~0.01 vCPU prom., ~32 MB RAM) | Estimado | ~\$0.52 | ~\$0.52 |
| **MySQL 8** (~0.10 vCPU prom., ~350 MB RAM) | Estimado | ~\$5.50 | ~\$5.50 |
| **Volúmenes persistentes** (MySQL 3 GB + Comprobantes 2 GB = 5 GB) | Confirmado (\$0.15/GB) | \$0.75 | \$0.75 |
| **Tráfico saliente (Egress)** (~5 GB/mes) | Confirmado (\$0.05/GB) | \$0.25 | \$0.25 |
| **Backups externos (Cloudflare R2 / S3)** (< 2 GB) | Estimado | **\$0.00 – \$0.05** (R2 incluye 10 GB gratis/mes) | **\$0.00 – \$0.05** |
| **DeepSeek API (`deepseek-flash`)** (~600 consultas/mes × ~1,800 tokens = ~1.1M tokens) | Estimado sobre tarifa confirmada | **\$0.20 – \$0.60** | **\$0.20 – \$0.60** |
| **Dominio propio (`.com` / `.cr`)** (anual prorrateado) | Estimado (externo) | ~\$1.00 – \$2.50 / mes | ~\$1.00 – \$2.50 / mes |
| **Total estimado infraestructura Railway (sin dominio)** | **Estimado** | **~\$10.42 / mes** *(credit \$5 + ~\$5.42 excedente)* | **\$20.00 / mes** *(todo cabe dentro del crédito de \$20)* |
| **Total mensual integral (con DeepSeek + backups + dominio)** | **Estimado** | **~\$11.60 – \$13.50 / mes** | **~\$21.20 – \$23.10 / mes** |

**Recomendación de plan:** iniciar con **Railway Hobby** (~\$11–\$14/mes total), pasando a **Railway Pro** solo si crece el volumen de tráfico, equipo o se superan 5 GB de almacenamiento.

### Límites y Alertas de Consumo
1. **En Railway:** configurar *Usage Limits* → **Hard Limit: \$20/mes** (Hobby) y **Email Alert: \$10/mes** para detectar cualquier pico anómalo antes de facturar de más.
2. **En DeepSeek Platform:** configurar recarga prepago controlada (p. ej. **\$5 USD**) sin recarga automática ilimitada y alerta al **80%**; además, el backend limita `AI_MAX_TOKENS=700` y cachea el resumen diario.

---

## 5. Configuración de `DEEPSEEK_API_KEY` en Railway
1. Ingresa al proyecto de Railway → selecciona el servicio **`backend`** → pestaña **Variables**.
2. Agrega exactamente:
   - `DEEPSEEK_API_KEY` = `(tu clave secreta de platform.deepseek.com)`
   - `DEEPSEEK_BASE_URL` = `https://api.deepseek.com`
   - `DEEPSEEK_MODEL` = `deepseek-flash`
   - `AI_ENABLED` = `true`
   - `AI_TIMEOUT_MS` = `15000`
   - `AI_MAX_TOKENS` = `700`
3. **Nunca** agregues `DEEPSEEK_API_KEY` en el servicio `frontend` ni la imprimas en logs.
4. Tras desplegar, ejecuta una sola vez desde la CLI/Shell de Railway:
   ```bash
   npm run verify:deepseek -- --strict
   ```
   para validar autenticación, modelo, latencia y respuesta JSON real.
