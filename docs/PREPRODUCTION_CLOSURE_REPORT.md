# Informe de Cierre de Auditoría Preproducción y Ajustes Finales — Nury's Salon

- **Fecha:** 2026-12-18
- **Estado:** Ajustes finales completados y verificados; listo para que la administradora autorice el despliegue de **Staging**.
- **Restricciones cumplidas:** No se contrataron servicios, no se crearon buckets, no se generaron gastos, no se modificaron DNS ni se desplegó información real.

---

## 1. Estado de CVE / Avisos de Dependencias (`npm audit`)
- **Frontend (`npm audit --omit=dev`):** **0 vulnerabilidades**.
- **Backend (`npm audit --omit=dev`):** **12 alertas** (1 crítica, 4 altas, 7 moderadas) documentadas en detalle en [DEPENDENCY_AUDIT.md](DEPENDENCY_AUDIT.md) junto con [npm-audit-backend-prod.json](audits/npm-audit-backend-prod.json) y [npm-audit-backend-all.json](audits/npm-audit-backend-all.json).
  - Ninguna tiene parche menor compatible (`npm outdated` confirmó que todas están en la última versión de su rama mayor actual). Se ejecutó únicamente `npm audit fix` sin `--force` (`sequelize-cli` `6.6.2 -> 6.6.5` en desarrollo) y se agregaron límites `.max(...)` faltantes en todos los arreglos Zod (`appointment.validator.js`, `expense.validator.js`, `settings.validator.js`, `transaction.validator.js`).
  - Todas las alertas tienen **impacto nulo o mitigado en tiempo de ejecución** (`tar@6.2.1` solo install-time de `bcrypt`; `exceljs@4.4.0`/`unzipper` solo escritura; `zod@3.25.76` acotado por `2mb` y `.max(...)`; `uuid@8.3.2` solo v4).
  - Pruebas backend tras ajustes: **37/37 aprobadas** en 6 archivos (`npm test`).

## 2. Pruebas de Cifrado Autenticado (`AES-256-GCM`)
- Se reemplazó `AES-256-CBC` en [backup-mysql.sh](../scripts/backup-mysql.sh) y [restore-mysql.sh](../scripts/restore-mysql.sh), y se incorporó cifrado nativo en [backup-mysql.ps1](../scripts/backup-mysql.ps1) y [restore-mysql.ps1](../scripts/restore-mysql.ps1) mediante [backup-crypto.js](../scripts/backup-crypto.js):
  - Algoritmo: **AES-256-GCM** con derivación `scrypt` (`salt` 16B aleatorio), **IV único de 12B**, `authTag` 16B y cabecera autenticada `NSB1`.
  - **SHA-256** conservado únicamente como verificación de almacenamiento/transporte, nunca como sustituto de autenticación criptográfica.
- **Pruebas automatizadas (`backend/tests/phase6.test.js`):** ida y vuelta exacta, unicidad de IV/salt, rechazo ante manipulación de 1 byte en texto cifrado, en `authTag` y en cabecera, y rechazo de clave errónea o corta (**4/4 en `phase6.test.js`**, parte de **37/37**).
- **Prueba CLI real:** respaldo cifrado `.zip.enc` + alteración de 1 byte rechazada con `[CRYPTO ERROR] Unsupported state or unable to authenticate data` (`exit=1`).

## 3. Pruebas de Restauración Real
- Respaldo cifrado AES-256-GCM de `nurys_salon` + comprobante de prueba (`test-gcm-verify.txt`), verificación `.sha256`, descifrado y autenticación AES-256-GCM y restauración completa en `nurys_salon_restore_verify`:
  - **19 tablas** restauradas e íntegras.
  - **6 archivos** de comprobantes restaurados incluyendo contenido exacto del comprobante de prueba.
  - Limpieza posterior ejecutada (`DROP DATABASE nurys_salon_restore_verify` y eliminación de temporales).

## 4. Preparación de Cloudflare R2 / S3
- Scripts y guía listos en [r2-sync.sh](../scripts/r2-sync.sh) y [R2_BACKUP_SETUP.md](R2_BACKUP_SETUP.md) (no-op seguro mientras `BACKUP_REMOTE_URI` esté vacío; sin bucket creado ni costos generados).
- Configurado para bucket privado, cifrado previo AES-256-GCM, retención de **14 días**, respaldo conjunto de MySQL y comprobantes, verificación SHA-256 remota y bitácora sin secretos.

## 5. Conexión DeepSeek
- Modelo fijado en `deepseek-flash` (`DEEPSEEK_BASE_URL=https://api.deepseek.com`, `AI_TIMEOUT_MS=15000`, `AI_MAX_TOKENS=700`).
- Verificación ejecutada: `npm run verify:deepseek -- --strict` imprimió estado de configuración sin revelar secretos y salió con código `1` al no estar aún configurada `DEEPSEEK_API_KEY`. El fallback determinístico (`AIFallbackService`) continúa operando sin bloquear el sistema.

## 6. Configuración de Staging en Railway y Seeders
- Manifiestos creados: [backend/railway.json](../backend/railway.json) (`healthcheckPath: /api/v1/health`) y [frontend/railway.json](../frontend/railway.json) (`healthcheckPath: /`), más guía [RAILWAY_STAGING_CHECKLIST.md](RAILWAY_STAGING_CHECKLIST.md) junto con [docker-compose.staging.yml](../docker-compose.staging.yml) y [.env.staging.example](../.env.staging.example).
- `SCHEDULER_ENABLED=true` en una sola réplica de `backend-staging`, volumen persistente `/app/uploads`, MySQL `nurys_salon_staging` aislado en red privada y `whatsapp_enabled=false`.
- **Auditoría de seeders:** el único archivo en `backend/src/database/seeders/` es [20261217000001-base-catalog.js](../backend/src/database/seeders/20261217000001-base-catalog.js), que carga exclusivamente las 6 categorías base y la fila inicial de `business_settings` (`whatsapp_enabled: false`, `onboarding_completed: false`) sin clientas, citas, pagos ni usuarios ficticios.

## 7. Variables Requeridas
- **Backend:** `NODE_ENV=production`, `PORT=4000`, `APP_TIMEZONE=America/Costa_Rica`, `TRUST_PROXY=true`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED`, `JWT_SECRET`, `JWT_EXPIRES_IN=12h`, `CORS_ORIGIN`, `UPLOADS_DIR=/app/uploads`, `SCHEDULER_ENABLED=true`, `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL=https://api.deepseek.com`, `DEEPSEEK_MODEL=deepseek-flash`, `AI_ENABLED=true`, `AI_TIMEOUT_MS=15000`, `AI_MAX_TOKENS=700`.
- **Frontend (build):** `VITE_API_BASE_URL`, `VITE_APP_NAME`.
- **Backups / R2 (cuando se autorice):** `BACKUP_ENCRYPTION_KEY`, `BACKUP_REMOTE_URI`, `RETENTION_DAYS=14`, `RCLONE_CONFIG_R2_*`.

## 8. Presupuesto Mensual Estimado (USD)
- **Alternativa recomendada — Railway Hobby:** suscripción **\$5.00/mes** (crédito incluido) + excedente estimado **~\$5.42/mes** (Backend + Frontend + MySQL + 5 GB volúmenes + 5 GB egress = **~\$10.42/mes**); con DeepSeek `deepseek-flash` (**~\$0.20–\$0.60/mes**), Cloudflare R2 (**\$0.00** dentro de 10 GB gratuitos y \$0 egress) y dominio externo (**~\$1.00–\$2.50/mes**): **~\$11.60 – \$13.50/mes**.
- **Alternativa 2 — Railway Pro:** **\$20.00/mes** (cubre consumo estimado en el crédito); total integral **~\$21.20 – \$23.10/mes**.
- **Controles:** Hard Limit \$20/mes y alerta \$10/mes en Railway; prepago controlado \$5 en DeepSeek.

## 9. Riesgos Pendientes
1. **Validación en vivo de DeepSeek:** pendiente hasta ingresar `DEEPSEEK_API_KEY` en Railway Staging y ejecutar `npm run verify:deepseek -- --strict` (mitigado por `AIFallbackService`).
2. **Alertas de dependencias sin parche menor (`zod@3`, `exceljs@4`, `tar@6` en build):** mitigadas en código y runtime; planificar actualización mayor controlada post-lanzamiento.
3. **Bucket R2 / S3 externo:** código listo (`r2-sync.sh`), pendiente de autorización para crear el bucket privado y almacenar credenciales.
