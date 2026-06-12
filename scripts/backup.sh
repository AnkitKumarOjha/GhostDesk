#!/usr/bin/env bash
# Daily Postgres backup (D5.6). Dumps the database to a timestamped, gzipped
# file. Run from cron/launchd, or manually. Requires `pg_dump` and DATABASE_URL.
#
#   DATABASE_URL=postgres://… ./scripts/backup.sh [output-dir]
#
# Restore (DESTRUCTIVE — into an empty database):
#   gunzip -c backups/ghostdesk-YYYYmmdd-HHMMSS.sql.gz | psql "$DATABASE_URL"
set -euo pipefail

OUT_DIR="${1:-backups}"
RETAIN_DAYS="${BACKUP_RETAIN_DAYS:-14}"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/ghostdesk-$STAMP.sql.gz"

echo "Backing up to $FILE …"
pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip > "$FILE"
echo "Done: $(du -h "$FILE" | cut -f1)"

# Prune old backups.
find "$OUT_DIR" -name 'ghostdesk-*.sql.gz' -type f -mtime "+$RETAIN_DAYS" -delete 2>/dev/null || true
