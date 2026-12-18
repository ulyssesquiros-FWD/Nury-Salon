#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ $# -lt 1 ]; then
  echo "Uso: $0 <archivo_respaldo.sql.gz[.enc]> [base_destino] [archivo_comprobantes] [dir_destino_comprobantes]"
  exit 1
fi

BACKUP_FILE="$1"
TARGET_DB="${2:-nurys_salon_restore_verify}"
RECEIPTS_FILE="${3:-}"
RECEIPTS_DIR="${4:-}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
RESTORE_USER="${RESTORE_USER:-${DB_USER:-}}"
RESTORE_PASSWORD="${RESTORE_PASSWORD:-${DB_PASSWORD:-}}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"

if ! [[ "$TARGET_DB" =~ ^[a-zA-Z0-9_]+$ ]]; then
  echo "Error: nombre de base destino inválido."
  exit 1
fi

if [ -f "${BACKUP_FILE}.sha256" ]; then
  (cd "$(dirname "$BACKUP_FILE")" && sha256sum -c "$(basename "${BACKUP_FILE}.sha256")")
fi

WORK_SQL_GZ="$BACKUP_FILE"
TMP_DEC=""
TMP_REC_DEC=""
trap 'rm -f "$TMP_DEC" "$TMP_REC_DEC"' EXIT

if [[ "$BACKUP_FILE" == *.enc ]]; then
  if [ -z "$BACKUP_ENCRYPTION_KEY" ]; then
    echo "Error: define BACKUP_ENCRYPTION_KEY para descifrar el respaldo."
    exit 1
  fi
  TMP_DEC="$(mktemp --suffix=.sql.gz)"
  node "$SCRIPT_DIR/backup-crypto.js" decrypt "$BACKUP_FILE" "$TMP_DEC"
  echo "[RESTORE] Autenticidad AES-256-GCM verificada."
  WORK_SQL_GZ="$TMP_DEC"
fi

echo "[RESTORE] Creando base destino '$TARGET_DB' si no existe..."
MYSQL_PWD="$RESTORE_PASSWORD" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$RESTORE_USER" \
  -e "CREATE DATABASE IF NOT EXISTS \`$TARGET_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "[RESTORE] Restaurando $BACKUP_FILE en $TARGET_DB..."
gzip -dc "$WORK_SQL_GZ" | MYSQL_PWD="$RESTORE_PASSWORD" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$RESTORE_USER" "$TARGET_DB"

if [ -n "$RECEIPTS_FILE" ] && [ -f "$RECEIPTS_FILE" ]; then
  if [ -f "${RECEIPTS_FILE}.sha256" ]; then
    (cd "$(dirname "$RECEIPTS_FILE")" && sha256sum -c "$(basename "${RECEIPTS_FILE}.sha256")")
  fi
  DEST="${RECEIPTS_DIR:-./restored_receipts_verify}"
  mkdir -p "$DEST"
  if [[ "$RECEIPTS_FILE" == *.enc ]]; then
    if [ -z "$BACKUP_ENCRYPTION_KEY" ]; then
      echo "Error: define BACKUP_ENCRYPTION_KEY para descifrar comprobantes."
      exit 1
    fi
    TMP_REC_DEC="$(mktemp --suffix=.tar.gz)"
    node "$SCRIPT_DIR/backup-crypto.js" decrypt "$RECEIPTS_FILE" "$TMP_REC_DEC"
    tar -xzf "$TMP_REC_DEC" -C "$DEST"
  else
    tar -xzf "$RECEIPTS_FILE" -C "$DEST"
  fi
  echo "[RESTORE] Comprobantes restaurados en $DEST"
fi

echo "[RESTORE] Restauración finalizada correctamente en $TARGET_DB."
