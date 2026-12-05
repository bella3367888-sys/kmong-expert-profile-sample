#!/usr/bin/env bash
# 새 버전으로 바꾸기. 새 파일을 이 폴더에 덮어쓴 뒤(또는 git pull 뒤) 실행한다.
#   sudo bash deploy/update.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_USER="news"

if [ -d "$APP_DIR/../.git" ] || [ -d "$APP_DIR/.git" ]; then
  echo "== git으로 새 버전 받기"
  sudo -u "$APP_USER" git -C "$APP_DIR" pull --ff-only
fi

echo "== 업데이트 전 백업"
sudo -u "$APP_USER" bash "$APP_DIR/deploy/backup.sh" || echo "   (백업 실패: 계속 진행해요. 백업 설정을 확인해 주세요)"

echo "== 설치와 빌드"
chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR' && npm ci && npm run build"

echo "== 다시 시작"
systemctl restart news
sleep 3
systemctl --no-pager --lines=5 status news || true
echo "업데이트 끝."
