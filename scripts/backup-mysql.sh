#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-nurys_salon}"
BACKUP_USER="${BACKUP_USER:-${DB_USER:-}}"
BACKUP_PASSWORD="${BACKUP_PASSWORD:-${DB_PASSWORD:-}}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
UPLOADS_DIR="${UPLOADS_DIR:-./backend/uploads/receipts}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"
BACKUP_REMOTE_URI="${BACKUP_REMOTE_URI:-}" # Ej: r2:nurys-salon-backups (deshabilitado si vacío)

mkdir -p "$BACKUP_DIR"
TS="$(date -u +%Y%m%d-%H%M%S)"
SQL_GZ="$BACKUP_DIR/${DB_NAME}-${TS}.sql.gz"
FINAL_DB_ARTIFACT="$SQL_GZ"
UPLOADS_TGZ="$BACKUP_DIR/receipts-${TS}.tar.gz"
FINAL_REC_ARTIFACT=""
LOG_FILE="$BACKUP_DIR/backup-history.log"
CRYPTO_MODE="sin_cifrado"

echo "[BACKUP] Respaldando base de datos $DB_NAME..."
MYSQL_PWD="$BACKUP_PASSWORD" mysqldump \
  -h "$DB_HOST" -P "$DB_PORT" -u "$BACKUP_USER" \
  --single-transaction --routines --triggers --set-gtid-purged=OFF \
  "$DB_NAME" | gzip -9 > "$SQL_GZ"

if [ -n "$BACKUP_ENCRYPTION_KEY" ]; then
  node "$SCRIPT_DIR/backup-crypto.js" encrypt "$SQL_GZ" "${SQL_GZ}.enc"
  rm -f "$SQL_GZ"
  FINAL_DB_ARTIFACT="${SQL_GZ}.enc"
  CRYPTO_MODE="AES-256-GCM"
fi

# SHA-256 valida integridad de transporte/almacenamiento (no sustituye la autenticación AES-256-GCM)
sha256sum "$FINAL_DB_ARTIFACT" > "${FINAL_DB_ARTIFACT}.sha256"
DB_HASH="$(awk '{print $1}' "${FINAL_DB_ARTIFACT}.sha256")"

if [ -d "$UPLOADS_DIR" ] && [ "$(ls -A "$UPLOADS_DIR" 2>/dev/null | grep -v '^\.gitkeep$' || true)" ]; then
  tar -czf "$UPLOADS_TGZ" --exclude='.gitkeep' -C "$UPLOADS_DIR" .
  FINAL_REC_ARTIFACT="$UPLOADS_TGZ"
  if [ -n "$BACKUP_ENCRYPTION_KEY" ]; then
    node "$SCRIPT_DIR/backup-crypto.js" encrypt "$UPLOADS_TGZ" "${UPLOADS_TGZ}.enc"
    rm -f "$UPLOADS_TGZ"
    FINAL_REC_ARTIFACT="${UPLOADS_TGZ}.enc"
  fi
  sha256sum "$FINAL_REC_ARTIFACT" > "${FINAL_REC_ARTIFACT}.sha256"
fi

# Sincronización externa Cloudflare R2 / S3 (no-op si BACKUP_REMOTE_URI está vacío)
if [ -n "$BACKUP_REMOTE_URI" ]; then
  BACKUP_DIR="$BACKUP_DIR" RETENTION_DAYS="$RETENTION_DAYS" BACKUP_REMOTE_URI="$BACKUP_REMOTE_URI" \
    bash "$SCRIPT_DIR/r2-sync.sh" "$FINAL_DB_ARTIFACT" "$FINAL_REC_ARTIFACT"
fi

# Retención de 14 días
find "$BACKUP_DIR" -type f \( -name "*.sql.gz*" -o -name "*.tar.gz*" -o -name "*.enc" -o -name "*.sha256" \) -mtime +"$RETENTION_DAYS" -delete

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) | DB=$DB_NAME | STATUS=OK | CRYPTO=$CRYPTO_MODE | FILE=$(basename "$FINAL_DB_ARTIFACT") | SHA256=$DB_HASH" >> "$LOG_FILE"
echo "[BACKUP] Completado ($CRYPTO_MODE): $FINAL_DB_ARTIFACT (SHA-256: $DB_HASH)"
