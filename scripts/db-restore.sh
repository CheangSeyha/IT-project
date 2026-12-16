#!/usr/bin/env bash
# Replace the OpportunityHub database with a backup made by db-backup.sh.
#
#   ./scripts/db-restore.sh backups/opphub-20261216-020000.dump        (asks you to type RESTORE)
#   ./scripts/db-restore.sh backups/opphub-20261216-020000.dump --yes  (no question, for scripts)
#
# Steps: back up the current database to backups/before-restore/ (so a wrong restore can be undone),
# stop the backend, drop and recreate the database, load the backup, start the backend again.
# On start the backend upgrades an older backup to the current schema and rebuilds the search index.
# Same settings as db-backup.sh (DB_SERVICE, DB_USER, DB_NAME), plus BACKEND_SERVICE (backend).
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1  # Git Bash on Windows: keep /tmp/... paths for the container as they are

file="${1:-}"
DB_SERVICE="${DB_SERVICE:-postgres}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-opportunity_hub}"
BACKEND_SERVICE="${BACKEND_SERVICE:-backend}"

if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "Usage: $0 <backup.dump> [--yes]" >&2
  echo "Backups available:" >&2
  ls -1t backups/opphub-*.dump 2>/dev/null | head -10 >&2 || echo "  (none in backups/)" >&2
  exit 1
fi

if [ "${2:-}" != "--yes" ]; then
  echo "This REPLACES everything in database '$DB_NAME' with: $file"
  read -r -p "Type RESTORE to continue: " answer
  [ "$answer" = "RESTORE" ] || { echo "Cancelled. Nothing changed."; exit 1; }
fi

inside="/tmp/restore.dump"
psql_admin() { docker compose exec -T "$DB_SERVICE" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

echo "1/5 Checking the backup file..."
docker compose cp "$file" "$DB_SERVICE:$inside" >/dev/null
docker compose exec -T "$DB_SERVICE" pg_restore --list "$inside" >/dev/null

echo "2/5 Saving the current database first (backups/before-restore/)..."
BACKUP_DIR=backups/before-restore KEEP=5 ./scripts/db-backup.sh

echo "3/5 Stopping the backend..."
docker compose stop "$BACKEND_SERVICE" 2>/dev/null || true

echo "4/5 Loading the backup..."
psql_admin -c "DROP DATABASE IF EXISTS \"$DB_NAME\" WITH (FORCE);"
psql_admin -c "CREATE DATABASE \"$DB_NAME\";"
docker compose exec -T "$DB_SERVICE" pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner --exit-on-error "$inside"
docker compose exec -T "$DB_SERVICE" rm -f "$inside"

echo "5/5 Starting the backend..."
docker compose start "$BACKEND_SERVICE" 2>/dev/null || echo "   (no backend container here: start the backend yourself)"

counts="$(docker compose exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" -tA -F ' ' \
  -c "SELECT (SELECT count(*) FROM users), (SELECT count(*) FROM opportunities);")"
read -r users listings <<<"$counts"
echo "Restored $file: $users users, $listings listings."
