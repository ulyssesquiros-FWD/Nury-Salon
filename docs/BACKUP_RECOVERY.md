# Estrategia de Respaldos (Backups) y Recuperación — Nury's Salon

## 1. Política de Respaldos
- **Frecuencia:** Respaldo lógico diario automatizado (fuera de horario pico, ej. `02:00 AM America/Costa_Rica`), complementado con los snapshots automáticos del proveedor MySQL.
- **Retención inicial:** **14 días** (configurable mediante `RETENTION_DAYS`).
- **Alcance completo:**
  1. Base de datos MySQL `nurys_salon` (`mysqldump --single-transaction --routines --triggers`).
  2. Comprobantes y archivos adjuntos almacenados en `UPLOADS_DIR/receipts`.
- **Cifrado autenticado AES-256-GCM y verificación de integridad:**
  - Al definir `BACKUP_ENCRYPTION_KEY` (mínimo 16 caracteres, recomendado 32+ aleatorios), tanto [backup-mysql.ps1](../scripts/backup-mysql.ps1) como [backup-mysql.sh](../scripts/backup-mysql.sh) invocan [backup-crypto.js](../scripts/backup-crypto.js) usando **AES-256-GCM** con derivación `scrypt` (`salt` 16B aleatorio), **IV único de 12 bytes** por archivo, etiqueta de autenticación `authTag` de 16 bytes y cabecera autenticada `NSB1`.
  - Cualquier alteración de un solo bit (en cabecera, `authTag` o texto cifrado) provoca el rechazo criptográfico inmediato durante el descifrado.
  - Adicionalmente, cada archivo genera su hash **`.sha256`** como control de integridad de almacenamiento y transferencia (el SHA-256 **no sustituye** la autenticación AES-256-GCM).
- **Almacenamiento externo independiente (Cloudflare R2 / S3):**
  - Ver guía dedicada en [R2_BACKUP_SETUP.md](R2_BACKUP_SETUP.md) y script [r2-sync.sh](../scripts/r2-sync.sh).
  - En producción, definir `BACKUP_REMOTE_URI` (ej. `r2:nurys-salon-backups`) y credenciales `RCLONE_CONFIG_R2_*` en variables de entorno para copiar fuera de Railway con retención de 14 días.
- **Bitácora de auditoría:** cada corrida se registra en `backups/backup-history.log` (fecha, base, modo criptográfico, tamaño, SHA-256, comprobantes, estado) sin imprimir claves ni secretos.

---

## 2. Scripts Incluidos

### Windows / Docker (desarrollo o verificación local)
- **Respaldar con cifrado AES-256-GCM:**
  ```powershell
  $env:BACKUP_ENCRYPTION_KEY = "<clave_segura_32_chars>"
  .\scripts\backup-mysql.ps1 -Database nurys_salon -RetentionDays 14
  ```
- **Restaurar respaldo cifrado en base aislada de verificación:**
  ```powershell
  $env:BACKUP_ENCRYPTION_KEY = "<clave_segura_32_chars>"
  .\scripts\restore-mysql.ps1 `
    -BackupFile .\backups\nurys_salon-YYYYMMDD-HHMMSS.zip.enc `
    -TargetDatabase nurys_salon_restore_verify `
    -ReceiptsArchive .\backups\receipts-YYYYMMDD-HHMMSS.zip.enc
  ```

### Linux / Producción
- **Respaldar (con cifrado AES-256-GCM y sincronización R2 opcional):**
  ```bash
  DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=nurys_salon DB_USER=nurys_backup DB_PASSWORD=*** \
  BACKUP_ENCRYPTION_KEY=*** BACKUP_REMOTE_URI=r2:nurys-salon-backups \
  ./scripts/backup-mysql.sh
  ```
- **Restaurar:**
  ```bash
  DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=nurys_backup DB_PASSWORD=*** \
  BACKUP_ENCRYPTION_KEY=*** \
  ./scripts/restore-mysql.sh ./backups/nurys_salon-YYYYMMDD-HHMMSS.sql.gz.enc nurys_salon_restore_verify
  ```

---

## 3. Verificación Periódica de Respaldos
Un respaldo solo se considera válido después de probar su descifrado y restauración:
1. Restaurar el archivo `.enc` más reciente en una base temporal aislada (`nurys_salon_restore_verify`).
2. Confirmar que un archivo alterado de 1 byte es rechazado por AES-256-GCM antes de tocar MySQL.
3. Comprobar conteo de tablas (19 tablas incluyendo `SequelizeMeta`) y registros clave (`users`, `service_transactions`, `payments`, `expenses`).
4. Eliminar la base temporal `nurys_salon_restore_verify` al concluir.
5. Para comprobantes, verificar la extracción de `receipts-*.enc` en una carpeta temporal aislada.
