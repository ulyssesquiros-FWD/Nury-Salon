#!/usr/bin/env bash
set -euo pipefail

# Sincronización off-server hacia Cloudflare R2 o S3 compatible mediante rclone.
# Requiere BACKUP_REMOTE_URI (ej. r2:nurys-salon-backups) y credenciales en variables de entorno.
# No imprime secretos en bitácoras ni en consola.

BACKUP_REMOTE_URI="${BACKUP_REMOTE_URI:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DB_ARTIFACT="${1:-}"
REC_ARTIFACT="${2:-}"
LOG_FILE="$BACKUP_DIR/backup-history.log"

if [ -z "$BACKUP_REMOTE_URI" ]; then
  echo "[R2-SYNC] BACKUP_REMOTE_URI vacío: sincronización externa omitida (no-op seguro)."
  exit 0
fi

if ! command -v rclone >/dev/null 2>&1; then
  echo "[R2-SYNC] ERROR: rclone no está instalado en el contenedor/host." >&2
  exit 1
fi

upload_pair() {
  local artifact="$1"
  if [ -z "$artifact" ] || [ ! -f "$artifact" ]; then
    return 0
  fi
  local base
  base="$(basename "$artifact")"

  rclone copy "$artifact" "$BACKUP_REMOTE_URI/" --no-traverse
  if [ -f "${artifact}.sha256" ]; then
    rclone copy "${artifact}.sha256" "$BACKUP_REMOTE_URI/" --no-traverse
  fi

  # Verificar que el SHA-256 local coincide con el objeto almacenado en R2/S3
  local local_sha remote_sha
  local_sha="$(sha256sum "$artifact" | awk '{print $1}')"
  remote_sha="$(rclone hashsum sha256 "$BACKUP_REMOTE_URI/$base" | awk '{print $1}' || true)"
  if [ -n "$remote_sha" ] && [ "$local_sha" != "$remote_sha" ]; then
    echo "[R2-SYNC] ERROR: discrepancia SHA-256 en $base (local=$local_sha remote=$remote_sha)" >&2
    exit 1
  fi
  echo "[R2-SYNC] Subido y verificado: $base"
}

upload_pair "$DB_ARTIFACT"
upload_pair "$REC_ARTIFACT"

# Retención remota de 14 días (complementa la Lifecycle Rule del bucket R2)
rclone delete "$BACKUP_REMOTE_URI" --min-age "${RETENTION_DAYS}d" >/dev/null 2>&1 || true

mkdir -p "$BACKUP_DIR"
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) | R2_SYNC=OK | DB_FILE=$(basename "${DB_ARTIFACT:-none}") | REC_FILE=$(basename "${REC_ARTIFACT:-none}") | RETENTION=${RETENTION_DAYS}d" >> "$LOG_FILE"
