#!/usr/bin/env bash
# Back up the OpportunityHub database from the Docker Compose "postgres" service.
#
#   ./scripts/db-backup.sh            -> backups/opphub-YYYYMMDD-HHMMSS.dump
#
# Settings (environment variables): BACKUP_DIR (default backups), KEEP (how many backups to keep,
# default 14; 0 keeps all), DB_SERVICE (postgres), DB_USER (postgres), DB_NAME (opportunity_hub).
# The file is checked before it is kept: a backup that can't be read is deleted and the script fails.
# See docs/operations/backup-restore.md.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1  # Git Bash on Windows: keep /tmp/... paths for the container as they are

BACKUP_DIR="${BACKUP_DIR:-backups}"
KEEP="${KEEP:-14}"
DB_SERVICE="${DB_SERVICE:-postgres}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-opportunity_hub}"

stamp="$(date +%Y%m%d-%H%M%S)"
name="opphub-$stamp.dump"
inside="/tmp/$name"
mkdir -p "$BACKUP_DIR"

echo "Backing up database '$DB_NAME'..."
docker compose exec -T "$DB_SERVICE" pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom --no-owner -f "$inside"

# Check the dump can be read and holds the main tables before keeping it.
tables="$(docker compose exec -T "$DB_SERVICE" pg_restore --list "$inside" | grep -cE 'TABLE public (users|opportunities) ' || true)"
if [ "$tables" -lt 2 ]; then
  docker compose exec -T "$DB_SERVICE" rm -f "$inside"
  echo "Backup check failed: the dump is missing the users or opportunities table." >&2
  exit 1
fi

docker compose cp "$DB_SERVICE:$inside" "$BACKUP_DIR/$name" >/dev/null
docker compose exec -T "$DB_SERVICE" rm -f "$inside"

# Keep only the newest $KEEP backups.
if [ "$KEEP" -gt 0 ]; then
  ls -1t "$BACKUP_DIR"/opphub-*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
    rm -f -- "$old"
    echo "Removed old backup: $old"
  done
fi

echo "Backup saved: $BACKUP_DIR/$name ($(du -h "$BACKUP_DIR/$name" | cut -f1))"
