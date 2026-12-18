# Preparación de Respaldos Externos en Cloudflare R2 / S3 — Nury's Salon

> **Estado actual:** Integración lista en código (`scripts/r2-sync.sh`, `scripts/backup-mysql.sh`, `scripts/backup-crypto.js`). **No se ha creado el bucket ni contratado ningún servicio todavía**; se activará únicamente tras autorización explícita.

---

## 1. Arquitectura de Seguridad del Respaldo Externo
1. **Cifrado autenticado previo a la subida (Client-Side AEAD):**
   - `scripts/backup-mysql.sh` y `scripts/backup-mysql.ps1` cifran tanto el dump SQL como los comprobantes (`receipts`) mediante `scripts/backup-crypto.js` con **AES-256-GCM** (`scrypt` + `salt` 16B + `IV` único 12B + `authTag` 16B + AAD `NSB1`).
   - El servidor remoto (R2/S3) nunca ve datos planos de clientas, finanzas ni comprobantes.
2. **Verificación de transporte e integridad SHA-256:**
   - Además del `authTag` criptográfico GCM, cada artefacto `.enc` genera un `.sha256` que `scripts/r2-sync.sh` compara tras subir (`rclone hashsum sha256`) y que `restore-mysql` verifica antes de descifrar.
   - *Regla de ingeniería:* **SHA-256 no sustituye la autenticación criptográfica**; únicamente verifica que no hubo corrupción en almacenamiento o red antes de pasar por `AES-256-GCM`.
3. **Bucket 100% privado:**
   - Sin acceso público (`Public Development URL` deshabilitado, sin dominio público adjunto).
4. **Retención de 14 días:**
   - Regla de ciclo de vida (*Object Lifecycle Rule*) configurada directamente en el bucket para expirar objetos a los **14 días**, reforzada por `rclone delete --min-age 14d` en `scripts/r2-sync.sh`.

---

## 2. Pasos Cuando la Administradora Autorice la Creación del Bucket
1. Crear bucket privado en Cloudflare R2:
   - Staging (opcional): `nurys-salon-backups-staging`
   - Producción: `nurys-salon-backups`
   - Ubicación sugerida: *Automatic* / *ENAM* (cercana a servidores en América).
   - Acceso público: **Deshabilitado**.
2. Configurar **Lifecycle Rule** en R2:
   - Nombre: `retention-14-days`
   - Acción: *Delete uploaded objects after **14 days***.
3. Generar un **API Token** en R2 con permiso mínimo (*Object Read & Write* **limitado únicamente a ese bucket**; nunca usar tokens globales de cuenta).
4. Configurar las variables en el ejecutor de respaldos (sin guardar secretos en archivos versionados; `rclone` lee automáticamente variables `RCLONE_CONFIG_R2_*`):
   ```env
   BACKUP_ENCRYPTION_KEY=<clave_fuerte_min_32_caracteres>
   BACKUP_REMOTE_URI=r2:nurys-salon-backups
   RETENTION_DAYS=14
   RCLONE_CONFIG_R2_TYPE=s3
   RCLONE_CONFIG_R2_PROVIDER=Cloudflare
   RCLONE_CONFIG_R2_ACCESS_KEY_ID=<r2_access_key_id>
   RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=<r2_secret_access_key>
   RCLONE_CONFIG_R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   RCLONE_CONFIG_R2_ACL=private
   ```
   *(Para Amazon S3 estándar, sustituir `PROVIDER=AWS` y la región/endpoint correspondientes.)*

---

## 3. Costo Estimado en Cloudflare R2
- **Almacenamiento gratuito incluido:** **10 GB / mes** (Standard Storage).
- **Egress (descargas/restauraciones):** **\$0.00 / GB** confirmado por Cloudflare R2.
- Para Nury's Salon (dumps + comprobantes de 14 días < 2 GB totales), el costo estimado de R2 es **\$0.00 / mes**.

---

## 4. Prueba de Restauración desde R2 (Procedimiento Operativo)
```bash
# 1. Descargar el respaldo más reciente a una carpeta aislada
mkdir -p ./restore_tmp
rclone copy r2:nurys-salon-backups/nurys_salon-YYYYMMDD-HHMMSS.sql.gz.enc ./restore_tmp/
rclone copy r2:nurys-salon-backups/nurys_salon-YYYYMMDD-HHMMSS.sql.gz.enc.sha256 ./restore_tmp/
rclone copy r2:nurys-salon-backups/receipts-YYYYMMDD-HHMMSS.tar.gz.enc ./restore_tmp/
rclone copy r2:nurys-salon-backups/receipts-YYYYMMDD-HHMMSS.tar.gz.enc.sha256 ./restore_tmp/

# 2. Verificar SHA-256, autenticar + descifrar AES-256-GCM y restaurar en base aislada
DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=nurys_restore DB_PASSWORD=*** \
BACKUP_ENCRYPTION_KEY=*** \
./scripts/restore-mysql.sh \
  ./restore_tmp/nurys_salon-YYYYMMDD-HHMMSS.sql.gz.enc \
  nurys_salon_restore_verify \
  ./restore_tmp/receipts-YYYYMMDD-HHMMSS.tar.gz.enc \
  ./restore_tmp/receipts_verify
```
