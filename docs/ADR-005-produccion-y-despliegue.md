# ADR-005: Configuración de Producción, Despliegue y Respaldos

- **Estado:** Aceptado (Fase 6)
- **Fecha:** 2026-12-18

## Contexto
Para llevar Nury's Salon a producción es necesario asegurar la conexión MySQL (TLS), proteger los archivos de comprobantes en almacenamiento persistente, garantizar un cierre ordenado del servidor (`graceful shutdown`), optimizar la carga del frontend y establecer un proceso probado de backup y restauración.

## Decisión
1. **Separación de configuraciones:** `env.js` y `database.js` soportan desarrollo/pruebas locales (`DB_SSL=false`) y producción (`DB_SSL=true`, pool 2–10 conexiones, `TRUST_PROXY=true`).
2. **Migraciones fuera del arranque:** Las migraciones nunca se ejecutan automáticamente al iniciar cada réplica; se aplican de forma controlada con `sequelize-cli db:migrate` en el paso de despliegue.
3. **Almacenamiento persistente de comprobantes:** `UPLOADS_DIR` configurable apunta a un volumen persistente (`/app/uploads`), con validación de extensión + MIME type y descarga únicamente autenticada.
4. **Scheduler único:** `SCHEDULER_ENABLED` permite desactivar `node-cron` en réplicas web adicionales si se escala horizontalmente, manteniendo además `GET_LOCK` sobre conexión dedicada y `dedup_key` único en MySQL.
5. **Frontend optimizado y PWA:** `vite.config.ts` divide chunks (`react-vendor`, `charts-vendor`, `icons-vendor`), `nginx.conf` habilita compresión gzip, caché inmutable en `/assets/` y fallback SPA, y `public/sw.js` + `manifest.json` habilitan instalación PWA excluyendo explícitamente `/api/*` del caché.
6. **Respaldos verificados con cifrado autenticado:** Estrategia diaria con retención de 14 días (`scripts/backup-mysql.*`, `scripts/restore-mysql.*`, `scripts/backup-crypto.js` con **AES-256-GCM** y sincronización opcional `scripts/r2-sync.sh`), probada mediante restauración real en una base aislada.
7. **Integración Continua (GitHub Actions):** `.github/workflows/ci.yml` valida en cada push/PR ausencia de secretos/archivos prohibidos, migraciones y suite completa en MySQL 8 (sin clave pagada de DeepSeek) y build de producción del frontend.
