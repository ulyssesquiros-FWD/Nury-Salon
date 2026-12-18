# Guía de Despliegue a Producción (Etapa B — Lanzamiento)

Esta guía describe los pasos exactos para lanzar **Nury's Salon** a producción cuando se autorice la Etapa B.

---

## 1. Preparación de Secretos y Variables
Genera valores **nuevos e independientes** para producción (nunca reutilizar los de desarrollo ni staging):
- `JWT_SECRET`: mínimo 32 caracteres aleatorios (ej. `openssl rand -hex 32`).
- `DB_USER` (`nurys_app`) y `DB_PASSWORD`: contraseña fuerte única; nunca usar `root` desde la app.
- `DB_SSL=true` y `DB_SSL_REJECT_UNAUTHORIZED=true`.
- `NODE_ENV=production`
- `APP_TIMEZONE=America/Costa_Rica`
- `TRUST_PROXY=true`
- `CORS_ORIGIN=https://tu-dominio-autorizado.com`
- `UPLOADS_DIR=/app/uploads` (montado sobre un volumen persistente)
- `SCHEDULER_ENABLED=true` (en **una sola instancia/réplica** del backend)
- `DEEPSEEK_API_KEY`: clave real de DeepSeek configurada únicamente en **Railway → Servicio `backend` → Variables** (nunca en frontend). Validar en vivo con `npm run verify:deepseek -- --strict` tras el despliegue.
- Frontend (`VITE_API_BASE_URL`): `https://api.tu-dominio-autorizado.com/api/v1` (o `/api/v1` si comparte dominio detrás de reverse proxy).

Para detalles de topología, staging en Railway y estimación de costos ver [RAILWAY_ARCHITECTURE.md](RAILWAY_ARCHITECTURE.md).

---

## 2. Orden Controlado de Despliegue

1. **Provisionar MySQL 8 administrado** con TLS habilitado, backups diarios y usuario `nurys_app` con permisos únicamente sobre `nurys_salon`.
2. **Ejecutar migraciones y catálogo base UNA SOLA VEZ** (desde un paso de release o CLI controlado, nunca automáticamente en cada arranque de réplica):
   ```bash
   cd backend
   NODE_ENV=production npx sequelize-cli db:migrate
   NODE_ENV=production npx sequelize-cli db:seed:all
   ```
   *(El seeder `20261217000001-base-catalog.js` es idempotente y solo carga las 6 categorías iniciales y la configuración vacía del salón, sin datos ficticios).*
3. **Desplegar Backend (`backend/Dockerfile`):**
   - Montar volumen persistente en `/app/uploads`.
   - Configurar healthcheck HTTP hacia `GET /api/v1/health`.
4. **Desplegar Frontend (`frontend/Dockerfile`):**
   - Compilado con `VITE_API_BASE_URL` apuntando al backend HTTPS.
   - Nginx configurado con `frontend/nginx.conf` (fallback SPA `try_files $uri $uri/ /index.html`, gzip y cabeceras de seguridad).
5. **Configurar Dominio y HTTPS:**
   - Apuntar registros DNS (`A`/`CNAME`) al proveedor autorizado.
   - Verificar emisión automática de certificado SSL y redirección forzada `HTTP -> HTTPS`.

---

## 3. Pruebas de Humo Post-Lanzamiento
1. Verificar `GET https://api.tu-dominio/api/v1/health` → `ok: true`, `database: "connected"`, `timezone: "America/Costa_Rica"`.
2. Abrir `https://tu-dominio` en navegador móvil y escritorio:
   - Confirmar redirección automática a `/configurar-cuenta` (solo si aún no existe administradora).
   - Crear la cuenta administradora real y completar la configuración inicial del salón.
   - Verificar en devtools que no haya errores CORS ni advertencias de contenido mixto HTTP/HTTPS.
3. Confirmar que el primer ciclo de `reminder_engine` se registró en `job_executions`.

---

## 4. Entorno de Staging Local / Pre-producción
Para validar cambios antes de llevarlos a producción usando contenedores aislados:
```powershell
copy .env.staging.example .env.staging
# Edita .env.staging con contraseñas exclusivas de staging
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
docker exec -it nurys_salon_backend_staging npx sequelize-cli db:migrate
docker exec -it nurys_salon_backend_staging npx sequelize-cli db:seed:all
```
Abrir `http://localhost:8080`.
