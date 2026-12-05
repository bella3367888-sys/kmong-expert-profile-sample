# 서버에 올리고 운영하기 (운영자용 안내)

이 안내는 기자님이 서비스를 인터넷에 여는 순서예요. 막히는 곳이 있으면 화면에 나온 글자를 그대로 Claude에게 보여 주세요.

## 준비물과 비용

| 준비물 | 어디서 | 대략 비용 |
|---|---|---|
| 도메인 1개 (예: `jnnews-helper.kr`) | 가비아, 후이즈, Cloudflare 등 | 연 1만~2만 원 |
| 국내 클라우드 서버 1대 (우분투 24.04, 2코어·4GB 이상) | 네이버 클라우드, KT 클라우드, AWS 서울 등 | 월 1만~3만 원 |
| Cloudflare 계정 (무료) | cloudflare.com | 무료 |
| Claude API 키 | console.anthropic.com | 쓴 만큼 |
| 네이버 검색 API 키 (지적기사용) | developers.naver.com | 무료 |
| 토스페이먼츠 가맹 (카드 결제를 받을 때만) | tosspayments.com — 사업자등록 필요 | 결제 수수료 |

**서버는 꼭 국내에 두세요.** 도청·시청·경찰 홈페이지 상당수가 해외 접속을 막아서, 해외 서버에서는 보도자료를 모을 수 없어요.

## 1. 도메인을 Cloudflare에 연결

1. Cloudflare에 가입하고 **사이트 추가**에서 산 도메인을 넣어요.
2. Cloudflare가 알려 주는 네임서버 2개를 도메인 산 곳의 네임서버 설정에 넣어요. (반영까지 몇 시간 걸릴 수 있어요)
3. DNS에 `A` 레코드를 추가해요: 이름 `@`(또는 `news`), 값은 **서버의 공인 IP**, 프록시는 **DNS only(회색 구름)**.

## 2. 서버 만들고 프로그램 올리기

1. 클라우드에서 우분투 서버를 만들고, 방화벽에서 **22(접속), 80, 443** 포트를 열어요.
2. 이 `news 1` 폴더를 서버에 올려요. (압축해서 올린 뒤 풀거나, git으로 받아요)
3. 서버에 접속해 폴더 안에서 한 줄 실행:
   ```
   sudo bash deploy/install.sh 내도메인주소 내이메일
   ```
   Node.js·HTTPS·자동 실행·매일 백업까지 알아서 설정돼요.
4. `.env` 파일을 열어 `ANTHROPIC_API_KEY` 등을 채우고 다시 시작해요:
   ```
   sudo nano .env
   sudo systemctl restart news
   ```
   **`BACKUP_PASSPHRASE` 값은 따로 적어 두세요.** 잃어버리면 백업을 풀 수 없어요.
5. 브라우저로 `https://내도메인주소`에 들어가 **설치할 때 적은 이메일로 가입하면 그 계정이 운영자**가 돼요. 다른 사람이 먼저 가입해도 승인 대기로만 들어와요.

## 3. 전용 수신 주소 켜기 (메일로 오는 보도자료)

1. Cloudflare → 도메인 → **Email → Email Routing**을 켜요. (메일용 도메인을 따로 쓰려면 `in.내도메인`처럼 하위 도메인을 써도 돼요)
2. **Workers**에서 새 워커를 만들고 `deploy/cloudflare-email-worker.js` 내용을 붙여넣어요.
3. 워커 설정 → 변수에 `APP_URL`(https://내도메인주소)과 `INBOUND_SECRET`(서버 `.env`의 같은 값)을 넣어요.
4. Email Routing → **Catch-all 주소** → 동작을 **Send to a Worker**, 방금 만든 워커를 골라요.
5. 서버 `.env`의 `INBOUND_DOMAIN`에 메일 도메인을 넣고 `sudo systemctl restart news`.
6. 회원은 **내 정보** 화면에서 자기 전용 주소를 보고, 네이버 메일 자동 전달에 넣으면 끝이에요.

## 4. 기관 홈페이지 수집 확인

운영자 화면 → **보도자료 수집**에서 기관마다 켜고 끌 수 있어요.

- 무안군청·신안군청은 확인을 마쳐서 처음부터 켜져 있어요.
- 나머지 기관은 해외에서 접속이 막혀 아직 게시판 구조를 확인하지 못했어요. 하나씩 **켜기 → 지금**을 눌러 보고, "실패"가 뜨면 기관 이름과 실패 문구를 Claude에게 보내 주세요. 게시판 주소를 고쳐 드려요.

## 5. 업데이트

새 버전 파일을 같은 폴더에 덮어쓴 뒤:
```
sudo bash deploy/update.sh
```
업데이트 전에 자동으로 백업을 한 번 만들어요.

## 6. 백업과 복구

- 매일 새벽 3시에 `/var/backups/news`에 암호화된 백업이 생기고 14일치가 남아요. 운영자 화면 → **백업**에서 마지막 백업 시각을 볼 수 있어요.
- 서버 밖에도 보관하려면 `rclone`으로 Cloudflare R2 같은 저장소를 연결하고 `.env`의 `RCLONE_REMOTE`를 채워요.
- 복구:
  ```
  sudo systemctl stop news
  openssl enc -d -aes-256-cbc -pbkdf2 -pass pass:'백업암호' -in news-날짜.tar.gz.enc | tar -xz -C /tmp/restore
  # /tmp/restore/app.db 를 data/app.db 로, files.tar 를 data/ 에 풀기
  sudo systemctl start news
  ```
  복구가 처음이면 Claude에게 화면을 보여 주며 같이 하세요.

## 7. PC판 자료 옮기기

PC판에서 쓰던 기사와 문체 예시를 운영자 계정으로 옮기려면, PC판 `data` 폴더를 서버에 올린 뒤:
```
sudo -u news npm run import-pc -- /올린경로/data
```

## 8. 카드 결제 켜기 (사업자등록 뒤)

1. 토스페이먼츠 가맹 후 **API 키**(클라이언트 키·시크릿 키)를 받아 `.env`의 `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY`에 넣어요.
2. 운영자 화면 → **요금제**에서 월 이용료(원)를 넣어요. 0이면 결제 버튼이 숨겨져요.
3. 결제가 켜지기 전에는 회원이 "운영자에게 문의"를 보고, 기자님이 운영자 화면에서 요금제를 직접 바꿔 주면 돼요.

## 서비스 전에 꼭 챙길 것

- 이용약관·개인정보처리방침 (회원 정보, 기사 자료 보관, "운영자는 회원 자료를 열람하지 않음" 명시)
- 사업자등록 (유료로 받을 때)
- 전남매일 겸직 규정 확인
