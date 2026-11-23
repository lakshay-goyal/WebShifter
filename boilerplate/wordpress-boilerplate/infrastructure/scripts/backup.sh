#!/usr/bin/env bash
# Export the database and uploads. Intended for the backups block's schedule.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/infrastructure/backup/artifacts}"
mkdir -p "$BACKUP_DIR"

echo "→ exporting database"
docker compose exec -T wordpress wp --allow-root db export - --add-drop-table | gzip > "$BACKUP_DIR/db-$STAMP.sql.gz"

echo "→ archiving uploads"
tar -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" -C wordpress/site/web/app uploads

echo "Backup written to $BACKUP_DIR"
