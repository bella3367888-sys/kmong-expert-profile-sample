#!/usr/bin/env bash
# 매일 새벽 cron으로 실행: DB와 첨부·사진 파일을 묶어 암호화해 보관한다.
# 필요한 값(.env): BACKUP_PASSPHRASE (필수), BACKUP_DIR (기본 /var/backups/news), RCLONE_REMOTE (선택, 예: r2:news-backup)
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$APP_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$APP_DIR/.env"
  set +a
fi
DATA_DIR="${NW_DATA_DIR:-$APP_DIR/data}"
DB_FILE="${NW_DB_PATH:-$DATA_DIR/app.db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/news}"
STATUS="$DATA_DIR/backup-status.json"
STAMP="$(date +%Y%m%d-%H%M)"
WORK="$(mktemp -d)"

write_status() {
  printf '{"lastOkAt": %s, "lastError": %s}\n' "$1" "$2" > "$STATUS"
}

fail() {
  local prev="null"
  if [ -f "$STATUS" ]; then prev="$(node -e 'try{const s=require(process.argv[1]);process.stdout.write(JSON.stringify(s.lastOkAt??null))}catch{process.stdout.write("null")}' "$STATUS")"; fi
  write_status "$prev" "\"$1 ($(date -Iseconds))\""
  exit 1
}
trap 'fail "백업 중 오류"' ERR
trap 'rm -r -f -- "$WORK"' EXIT

[ -n "${BACKUP_PASSPHRASE:-}" ] || fail "BACKUP_PASSPHRASE가 비어 있어요"
mkdir -p "$BACKUP_DIR"

# 실행 중에도 안전하게 DB 사본을 만든다.
node -e 'const D=require(process.argv[1]);const db=new D(process.argv[2],{readonly:true});db.backup(process.argv[3]).then(()=>db.close())' \
  "$APP_DIR/node_modules/better-sqlite3" "$DB_FILE" "$WORK/app.db"

tar -C "$DATA_DIR" --exclude="./app.db" --exclude="./app.db-wal" --exclude="./app.db-shm" -cf "$WORK/files.tar" .
tar -C "$WORK" -czf "$WORK/news-$STAMP.tar.gz" app.db files.tar
openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -in "$WORK/news-$STAMP.tar.gz" -out "$BACKUP_DIR/news-$STAMP.tar.gz.enc"

if [ -n "${RCLONE_REMOTE:-}" ]; then
  rclone copy "$BACKUP_DIR/news-$STAMP.tar.gz.enc" "$RCLONE_REMOTE"
fi

# 14일 지난 백업은 정리한다.
find "$BACKUP_DIR" -name 'news-*.tar.gz.enc' -mtime +14 -delete

write_status "\"$(date -Iseconds)\"" null
echo "백업 완료: $BACKUP_DIR/news-$STAMP.tar.gz.enc"
