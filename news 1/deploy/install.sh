#!/usr/bin/env bash
# 우분투 서버 처음 설치. 이 폴더(news 1)를 서버에 올린 뒤, 그 안에서 한 번 실행한다.
#   sudo bash deploy/install.sh 도메인주소 운영자이메일
# 예: sudo bash deploy/install.sh news.example.kr me@example.com
set -euo pipefail

DOMAIN="${1:-}"
ADMIN_EMAIL="${2:-}"
if [ -z "$DOMAIN" ] || [ -z "$ADMIN_EMAIL" ]; then
  echo "도메인 주소와 운영자 이메일을 함께 적어 주세요. 예: sudo bash deploy/install.sh news.example.kr me@example.com"
  echo "(이 이메일로 가입한 계정만 운영자가 돼요)"
  exit 1
fi
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_USER="news"

echo "== 0. 서버 시간대를 한국으로"
timedatectl set-timezone Asia/Seoul || true

echo "== 1. Node.js 22, Caddy(HTTPS), 도구 설치"
apt-get update -y
apt-get install -y curl ca-certificates gnupg openssl debian-keyring debian-archive-keyring apt-transport-https
if ! command -v node >/dev/null || [ "$(node -v | cut -c2- | cut -d. -f1)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "== 2. 서비스 계정과 폴더"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$APP_DIR/data" /var/backups/news
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"
  sed -i "s#^APP_URL=.*#APP_URL=https://$DOMAIN#" "$APP_DIR/.env"
  sed -i "s#^ADMIN_EMAIL=.*#ADMIN_EMAIL=$ADMIN_EMAIL#" "$APP_DIR/.env"
  sed -i "s#^INBOUND_SECRET=.*#INBOUND_SECRET=$(openssl rand -hex 24)#" "$APP_DIR/.env"
  sed -i "s#^BACKUP_PASSPHRASE=.*#BACKUP_PASSPHRASE=$(openssl rand -hex 24)#" "$APP_DIR/.env"
  sed -i "s#^BILLING_ENC_KEY=.*#BILLING_ENC_KEY=$(openssl rand -hex 32)#" "$APP_DIR/.env"
  echo "   .env를 만들었어요. ANTHROPIC_API_KEY 등은 설치 뒤 직접 채워 주세요."
fi
chmod 600 "$APP_DIR/.env"
chown -R "$APP_USER":"$APP_USER" "$APP_DIR" /var/backups/news

echo "== 3. 프로그램 설치와 빌드"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR' && npm ci && npm run build"

echo "== 4. 자동 실행 (systemd)"
sed -e "s#__APP_DIR__#$APP_DIR#g" -e "s#__USER__#$APP_USER#g" "$APP_DIR/deploy/news.service" > /etc/systemd/system/news.service
systemctl daemon-reload
systemctl enable --now news

echo "== 5. HTTPS (Caddy)"
sed "s#__DOMAIN__#$DOMAIN#g" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "== 6. 매일 새벽 3시 백업"
printf 'CRON_TZ=Asia/Seoul\n0 3 * * * %s bash %q >> /var/backups/news/backup.log 2>&1\n' "$APP_USER" "$APP_DIR/deploy/backup.sh" > /etc/cron.d/news-backup

echo
echo "설치 끝. https://$DOMAIN 에 접속해 $ADMIN_EMAIL 로 가입하면 그 계정이 운영자가 돼요."
echo "남은 일: $APP_DIR/.env 에 ANTHROPIC_API_KEY 등을 넣고  sudo systemctl restart news"
