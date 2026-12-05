# 서남부권 기자용 웹 서비스 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1차 PC 프로그램(`news 1/`)을 회원·수집·문체·요금제·홍보기사·지적기사·결제가 있는 다중 사용자 웹 서비스로 확장한다.

**Architecture:**
- 같은 Next.js 15 앱을 확장한다. 저장소는 서버 한 대의 SQLite(WAL)이고, 모든 개인 데이터 행에 `user_id`를 둔다. 조회는 항상 로그인 사용자 기준으로 거른다.
- 인증은 서버 세션 쿠키와 라우트별 `requireUser()`로 한다. Next 미들웨어는 SQLite를 못 쓰므로 Origin 검사만 한다.
- AI 호출에는 요금제 등급(`basic` | `pro`)과 계량을 붙인다. `AsyncLocalStorage`로 요청 단위 사용량을 기록해 한도와 비용을 계산한다.
- 수집은 `instrumentation.ts`에서 서버 시작 시 주기 작업으로 돈다. 대상은 두 가지다.
  - 기관 홈페이지 게시판: 코드 설정 + 공용 어댑터
  - 전달 메일: Cloudflare Email Worker가 원문 MIME을 `/api/inbound`로 POST

**Tech Stack:** Next.js 15 (App Router, TS), better-sqlite3, node:crypto(scrypt), cheerio, @anthropic-ai/sdk 1.16, mailparser, kordoc/pdf-parse/mammoth (기존), vitest, playwright(e2e)

**Spec:** `news 1/docs/specs/2026-12-03-news-service-design.md` (기반: `2026-12-02-news-writer-design.md`)

## Global Constraints

모든 경로는 `news 1/` 기준이다.
- 1차 기사 작성 원칙(1차 설계서 7장)은 모든 기사 종류에 적용한다. 개인정보 가림은 AI에 보내기 전과 출력 모두에 적용한다.
- 모델:
  - 무료 초안: `claude-haiku-5-5` (effort `medium`, 서버측 폴백 없음)
  - 유료 초안·문체 분석·홍보·지적: `claude-opus-5-5` (effort `high`, `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`)
  - 검증: `claude-sonnet-5-5` (effort `high`, 같은 폴백)
- 비용 계산 단가 (USD / 1M 토큰, 입력/출력):
  - Opus 5.5: 4 / 20
  - Sonnet 5.5: 2 / 10
  - Haiku 5.5: 0.10 / 0.50
  - 캐시 읽기는 입력 단가의 0.1배
- 손님 메일 비밀번호는 받지 않는다. 네이버 IMAP은 `role=admin` 계정에서만 쓴다.
- 운영자 화면과 모든 API는 다른 회원의 기사·초안·메일·문체 본문을 돌려주지 않는다. 로그(`console.*`)에 본문을 남기지 않는다.
- 다른 회원 자료 id로 요청하면 404 "찾을 수 없습니다"로 답한다. 존재 여부를 드러내지 않는다.
- 홍보기사 표시 문구는 코드가 붙인다. 허용값은 "[광고]"(기본), "[기획]", "[AD]"이고 빈 값은 불가.
- 요금제 값은 `config` 테이블에 두고 운영자 화면에서 바꾼다. 기본값:
  - `free_daily_press` = 5
  - `paid_monthly_press` = 300
  - `paid_monthly_ad` = 60
  - `paid_monthly_critique` = 30
  - `style_trials` = 3
  - `monthly_cost_cap_usd` = 200
  - `price_text` = "월 이용료는 운영자에게 문의하세요"
- 화면 문구는 한국어, 해요체.
- 환경변수: `APP_URL`, `ANTHROPIC_API_KEY`, `INBOUND_SECRET`, `INBOUND_DOMAIN`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY`, `BACKUP_DIR`, `NW_DATA_DIR`, `NW_DB_PATH`. 값이 없으면 해당 기능만 꺼지고 안내 문구를 보인다.
- 테스트는 `npm test`(단위·API)와 `npm run test:e2e`(빌드 후 화면). 기존 93개 테스트는 계속 통과하거나 다중 사용자에 맞게 고친다.

## Review Focus

1. **다른 회원 자료 id 직접 요청** (기사, 사진, 내보내기, 검증, 문체 비교, 내 메일): 모든 경로에서 404여야 한다. → Task 3 `tests/isolation.test.ts`가 라우트 전체를 두 사용자로 돈다.
2. **한도 경계와 동시 요청**:
   - 무료 5건째는 되고 6건째는 막힌다.
   - 한도 1건 남았을 때 두 요청이 동시에 오면 하나만 통과한다. 사용량은 시작 시 예약하고, 실패하면 되돌린다.
   - 월·일 경계는 한국 시간(Asia/Seoul) 기준이다.
   → Task 5 테스트.
3. **승인 대기·정지 계정**: 로그인은 되어도 모든 기능 API가 403이고 안내만 보인다. 정지 시 기존 세션도 즉시 막힌다. → Task 2 테스트.
4. **전달 메일 경계**:
   - 모르는 수신 주소는 버린다.
   - 같은 메일이 두 번 오면 한 번만 저장한다 (Message-ID 기준).
   - 네이버 전달 인증 메일은 "기타 메일"에 보인다.
   - 7일 지난 미사용 기타 메일은 지운다.
   → Task 7 테스트.
5. **수집기 실패**:
   - 사이트가 HTML 구조를 바꾸거나 접속이 끊겨도 다른 기관 수집은 계속된다.
   - 실패 일수가 운영자 화면에 보인다.
   - 같은 글은 두 번 저장하지 않는다.
   → Task 8 테스트.

---

## 파일 구조 (새로 만들거나 크게 바뀌는 것)

| 경로 | 역할 |
|---|---|
| `lib/db.ts` | 스키마 생성과 버전 이전(`schema_version`) |
| `lib/auth.ts` | 비밀번호 해시, 세션 발급·확인, `requireUser`, `requireAdmin`, 로그인 시도 제한 |
| `lib/users.ts` | 회원 CRUD, 승인, 정지, 요금제, 수신 토큰 |
| `lib/store.ts` | 기사 저장 (`user_id` 필수 인자) |
| `lib/config.ts` | 요금제 값 읽기·쓰기 |
| `lib/meter.ts` | AsyncLocalStorage 계량, 비용 계산, 사용량 기록 |
| `lib/quota.ts` | 한도 확인·예약·되돌리기, 월 비용 상한 |
| `lib/claude.ts` | `tier` 옵션 (`basic` / `pro` / `verify`) |
| `lib/press/` | 보도자료 항목 저장소 (`pressStore.ts`), 전달 메일 수신 (`inbound.ts`) |
| `lib/crawl/` | 어댑터 (`adapter.ts`), 기관 설정 (`agencies.ts`), 실행기 (`runner.ts`) |
| `lib/style.ts` | 문체 분석·저장, 초안 프롬프트용 문체 블록 |
| `lib/adDraft.ts` | 홍보기사 초안과 표현 점검 |
| `lib/critique/` | 네이버 검색 (`search.ts`), 사안 후보 (`issues.ts`), 초안 (`draft.ts`) |
| `lib/billing.ts` | 토스 빌링 (키 없으면 비활성) |
| `instrumentation.ts` | 서버 시작 시 수집·정리·결제 주기 작업 시작 |
| `app/(auth)/login`, `signup`, `pending` | 인증 화면 |
| `app/admin/*` | 운영자 화면 |
| `app/style`, `app/ad/new`, `app/critique`, `app/plans`, `app/account` | 사용자 화면 |
| `deploy/` | 서버 설치·업데이트·백업 스크립트, Cloudflare 메일 워커, 운영 안내서 |
| `scripts/import-pc.ts` | PC판 data 폴더를 운영자 계정으로 옮기기 |

---

## S1 기반

### Task 1: 스키마 버전 이전과 사용자별 기사 저장

**Files:** Modify `lib/db.ts`, `lib/store.ts`, `lib/types.ts`; Test `tests/store.test.ts`

**Interfaces:**
- Produces:
  - `getDb()`. 스키마 v2 테이블:
    - `users(id TEXT PK, email TEXT UNIQUE, pw_hash, name, outlet, regions_json, phone, role, status, plan, inbox_token TEXT UNIQUE, style_trials_used INT, created_at)`
    - `sessions(token_hash PK, user_id, expires_at)`
    - `articles`에 `user_id` 열 추가
    - `press_items`, `press_done`, `other_mail`, `style_profiles`, `usage`, `config`, `crawl_state`, `billing` (각 Task가 열 정의)
  - `saveArticle(userId: string, a: Article): void`
  - `getArticle(userId: string, id: string): Article | null`
  - `listArticles(userId: string)`
  - `deleteArticle(userId: string, id: string): void`
  - `Article`에 `userId: string`, `styleDraft?: Draft | null`, `label?: string` 추가

- [ ] **Step 1: 실패하는 테스트**
  - `it("다른 사용자의 기사는 보이지 않는다")`: u1이 저장한 기사가 `getArticle("u2", id)`에서 `null`이고, `listArticles("u2")`가 `[]`다.
  - `it("v1 DB를 열면 user_id 열이 생기고 기존 행은 'legacy'")`: v1 스키마로 만든 파일을 열었을 때 `PRAGMA table_info(articles)`에 `user_id`가 있고 값이 `"legacy"`다.
- [ ] **Step 2: 실행해 실패 확인.** `npx vitest run tests/store.test.ts` → FAIL
- [ ] **Step 3: 구현**
  - `meta.schema_version`으로 버전 이전을 한 번만 실행한다. v1 → v2는 `ALTER TABLE articles ADD COLUMN user_id TEXT DEFAULT 'legacy'`와 새 테이블 생성이다.
  - 모든 store 함수의 WHERE에 `user_id = ?`를 넣는다.
  - `processed_mail` 키는 `${userId}:${uid}:${attachment}`로 바꾼다.
- [ ] **Step 4: 기존 호출부 컴파일 오류 수정 후 `npm test` 통과.** 임시로 호출부는 `"legacy"`를 넘기고 Task 3에서 실제 사용자로 교체한다.
- [ ] **Step 5: 커밋** `feat(service): 스키마 v2와 사용자별 기사 저장`

### Task 2: 회원·세션·승인

**Files:**
- Create: `lib/auth.ts`, `lib/users.ts`, `app/api/auth/{signup,login,logout,me}/route.ts`, `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`, `app/(auth)/pending/page.tsx`
- Modify: `middleware.ts`, `lib/localOnly.ts` → `lib/origin.ts`, `lib/errors.ts`
- Test: `tests/auth.test.ts`

**Interfaces:**
- Produces:
  - `hashPassword(pw: string): Promise<string>` (scrypt, `salt$hash` hex)
  - `verifyPassword(pw: string, stored: string): Promise<boolean>`
  - `createUser(input: {email, password, name, outlet, regions: string[], phone}): Promise<User>`
    - 첫 가입자는 `role="admin"`, `status="active"`. 나머지는 `role="member"`, `status="pending"`, `plan="free"`
    - `inbox_token`은 소문자·숫자 10자 랜덤
  - `getUser(id)`, `findUserByEmail(email)`, `listUsers()`
  - `updateUser(id, patch: Partial<Pick<User,"status"|"plan"|"name"|"outlet"|"regions"|"phone">>)`
  - `createSession(userId): string` (토큰 원문 반환, DB에는 sha256만, 30일)
  - `userFromRequest(req: Request): User | null` (쿠키 `nw_session`)
  - `requireUser(req, {allowPending?: boolean}): User` (없으면 `UnauthorizedError` 401, pending/suspended면 `ForbiddenError` 403)
  - `requireAdmin(req): User`
  - `type User = {id, email, name, outlet, regions: string[], phone, role: "admin"|"member", status: "pending"|"active"|"suspended", plan: "free"|"paid", inboxToken, styleTrialsUsed, createdAt}`
  - 로그인 시도 제한: 같은 이메일로 15분에 5회 실패하면 `TooManyError` 429

- [ ] **Step 1: 실패하는 테스트**
  - 첫 가입자는 admin+active이고, 둘째는 pending이다.
  - 틀린 비밀번호 5회 뒤 맞는 비밀번호도 429다.
  - pending 사용자로 `requireUser`를 부르면 403 "운영자 승인을 기다리고 있어요"다.
  - 정지하면 같은 세션의 다음 요청이 403이다.
  - 응답 JSON에 `pw_hash`가 없다.
  - 세션 쿠키는 `HttpOnly; SameSite=Lax`이고, `APP_URL`이 https면 `Secure`가 붙는다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - `lib/origin.ts`: `isAllowedRequest(req)`. 허용 호스트는 `APP_URL`의 호스트와 localhost류다. GET이 아닌 요청에 Origin이 있으면 허용 호스트와 같아야 한다.
  - 미들웨어 동작:
    - `/login`, `/signup`, `/api/auth/*`, `/api/inbound`, `/manifest.webmanifest`, 정적 파일을 제외하고 `nw_session` 쿠키가 없으면 페이지는 `/login`으로 보내고, API는 401로 답한다.
    - 세션 검증 자체는 라우트에서 한다.
  - `errors.ts`에 401, 403, 429 매핑을 추가한다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 회원가입·로그인·승인 대기`

### Task 3: 모든 기존 API를 로그인 사용자 기준으로

**Files:**
- Modify: `app/api/articles/**`, `app/api/inbox/route.ts`, `app/api/settings/**`, `app/api/agencies/**`, `lib/createFromPress.ts`
- Test: `tests/isolation.test.ts`, 기존 `tests/api.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `requireAdmin` (Task 2), store (Task 1)
- Produces:
  - `createFromMail(userId, uid, attachment, length, agencyId)`
  - `createFromUpload(userId, files, pasted, length, agencyId)`
  - 사진 경로는 `data/photos/{userId}/{articleId}/`
  - `/api/inbox`, `/api/settings`, 출입처 수정 API는 admin 전용이다.

- [ ] **Step 1: 실패하는 테스트**
  - `tests/isolation.test.ts`: u1이 만든 기사 id로 u2가 GET/PUT/DELETE, `/verify`, `/export`, `/photos/p1`을 요청하면 모두 404다.
  - member가 `/api/settings` GET을 요청하면 403이다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 각 라우트 첫 줄에서 `requireUser(req)`를 부르고 `user.id`를 넘긴다.
- [ ] **Step 4: 기존 api 테스트에 로그인 헬퍼(`tests/helpers.ts`의 `loginAs(role)` → 쿠키 헤더)를 추가하고 전체 통과**
- [ ] **Step 5: 커밋** `feat(service): 기존 기능을 사용자별로 분리`

### Task 4: 화면 골격 — 로그인 상태 내비, 모바일, 홈 화면 앱

**Files:**
- Modify: `app/layout.tsx`, `app/globals.css`, `components/SetupBanner.tsx`, `app/articles/[id]/page.tsx`
- Create: `components/Nav.tsx`, `app/manifest.ts`, `public/icon-192.png`, `public/icon-512.png`, `app/account/page.tsx`
- Test: `tests/e2e/ui.e2e.ts`

**Interfaces:**
- Consumes: `/api/auth/me` → `{user: PublicUser, usage: UsageSummary}` (`UsageSummary`는 Task 5)
- Produces: `PublicUser` (User에서 `inboxToken` 포함, `pw_hash` 없음). `Nav`는 role에 따라 운영자 메뉴를 보인다.

- [ ] **Step 1: e2e 테스트 수정**
  - 가입 → (첫 사용자라 admin) → 붙여넣기 기사 흐름 (Claude 호출은 e2e 서버에서 `NW_FAKE_AI=1`이면 고정 응답)
  - 375px 폭에서 작업 화면에 `[원문] [기사]` 탭이 보이고 전환된다.
  - 둘째 가입자는 `/pending` 안내를 본다.
- [ ] **Step 2: 실패 확인** `npm run build && npm run test:e2e`
- [ ] **Step 3: 구현**
  - 작업 화면은 760px 이하에서 2칸 대신 탭으로 바꾼다.
  - `manifest.ts`: `name: "기사 작성 도우미"`, `display: "standalone"`.
  - `/account`: 내 정보, 전용 수신 주소, 네이버 자동 전달 설정 안내, 비밀번호 변경.
  - `lib/claude.ts`: `NW_FAKE_AI=1`이면 고정 응답을 돌려준다. e2e 전용이고 운영에서는 무시된다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 로그인 내비·모바일 화면·홈 화면 앱`

### Task 5: 모델 등급·계량·한도

**Files:**
- Create: `lib/meter.ts`, `lib/quota.ts`, `lib/config.ts`
- Modify: `lib/claude.ts`, `lib/pressDraft.ts`, `lib/verify.ts`, `lib/createFromPress.ts`
- Test: `tests/quota.test.ts`, `tests/claude.test.ts`

**Interfaces:**
- Produces:
  - `type Tier = "basic" | "pro" | "verify"`
  - `claudeJson({system, user, schema, tier})` (`effort`는 tier가 정한다)
  - `MODEL_BY_TIER = {basic: "claude-haiku-5-5", pro: "claude-opus-5-5", verify: "claude-sonnet-5-5"}`
  - `costUsd(model, usage: {input_tokens, output_tokens, cache_read_input_tokens?, cache_creation_input_tokens?}): number`
  - `withMeter<T>(ctx: {userId: string, kind: UsageKind}, fn: () => Promise<T>): Promise<T>`: 실행 중 모든 Claude 호출의 사용량을 `usage` 테이블에 기록한다.
  - `type UsageKind = "press" | "style" | "ad" | "critique" | "verify" | "style_analyze"`
  - `getConfig(): PlanConfig`, `setConfig(patch)`
  - `reserve(user: User, kind: "press" | "style" | "ad" | "critique"): Reservation`
    - 남은 건수가 없으면 `QuotaError(message)` 402
    - 무료 사용자의 ad/critique는 `QuotaError("유료 기능이에요")`
    - 이번 달 전체 비용이 상한 이상이면 무료 사용자는 `QuotaError("오늘은 무료 사용량이 모두 찼어요…")`
  - `Reservation.release()`는 실패 시 되돌린다. 성공하면 `commit(articleId)`.
  - `usageSummary(user): {plan, pressLeft, adLeft, critiqueLeft, styleTrialsLeft, period: "day"|"month"}`
  - `monthlyCost(): {total: number, byUser: Record<string, number>}`
  - `usage` 테이블: `(id, user_id, kind, model, input_tokens, output_tokens, cost_usd, created_at)`
  - `reservations` 테이블: `(id, user_id, kind, created_at, state)`
  - 건수는 `reservations`에서 state가 reserved 또는 committed인 행만 센다. 기간 경계는 Asia/Seoul 기준이다.

- [ ] **Step 1: 실패하는 테스트**
  - 무료 사용자 `reserve("press")` 5회는 성공하고, 6회째는 `QuotaError`다.
  - release한 예약은 세지 않는다.
  - KST 자정 직전과 직후의 날짜 구분이 맞다 (`vi.setSystemTime`).
  - 무료 사용자 `reserve("ad")`는 "유료 기능이에요"다.
  - `costUsd("claude-opus-5-5", {input_tokens: 1_000_000, output_tokens: 1_000_000})`는 24다.
  - basic tier 요청 본문에 `fallbacks`가 없고 model이 haiku다 (스텁 fetch로 본문 검사).
  - pro tier 요청에는 `fallbacks: "default"`가 있다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - 초안 tier:
    - `writePressDraft(sources, opts & {tier, style?: StyleBlock})`. `style` 인자는 Task 10에서 채운다.
    - 무료 사용자의 보도자료 초안은 basic, 유료는 pro다.
  - 검증은 항상 verify tier다.
  - `createFromPress`가 reserve, withMeter, commit/release로 감싼다. "다시 검증"은 건수에 넣지 않고 비용만 기록한다. 설계서는 "한도에 포함"이지만 검증만 따로 세면 사용자가 헷갈리므로 빌더 판단으로 비용만 센다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 모델 등급·사용량 계량·요금제 한도`

### Task 6: 운영자 화면과 PC판 자료 옮기기

**Files:**
- Create:
  - `app/admin/page.tsx` (회원)
  - `app/admin/config/page.tsx`
  - `app/admin/crawl/page.tsx` (Task 8에서 채움)
  - `app/api/admin/users/route.ts`, `app/api/admin/users/[id]/route.ts`, `app/api/admin/config/route.ts`
  - `scripts/import-pc.ts`
- Test: `tests/admin.test.ts`

**Interfaces:**
- Consumes: `listUsers`, `updateUser`, `monthlyCost`, `getConfig`, `setConfig`
- Produces:
  - `GET /api/admin/users`: `[{id, email, name, outlet, regions, phone, status, plan, createdAt, monthCostUsd, monthCount}]`. 기사 제목이나 본문은 없다.
  - `PUT /api/admin/users/:id {status?, plan?}`
  - `GET/PUT /api/admin/config`
  - `importPc(dataDir: string, adminId: string): {articles: number, styleSamples: number}`: PC판 `app.db` 기사를 `user_id=adminId`로 옮기고 `settings.json`의 `styleExamples`를 문체 샘플로 옮긴다. 실행은 `npm run import-pc -- <폴더>`.

- [ ] **Step 1: 실패하는 테스트**
  - member가 `/api/admin/users`를 요청하면 403이다.
  - admin 응답 JSON 문자열에 회원 기사 제목이 포함되지 않는다.
  - 승인하면 pending이 active로 바뀐다.
  - `importPc`가 픽스처 v1 DB의 기사 2건을 옮긴다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 운영자 메인에는 승인 대기 목록이 맨 위에 오고, 이번 달 전체 AI 비용과 상한 대비 비율을 보인다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 운영자 화면과 PC판 자료 옮기기`

## S2 수집

### Task 7: 전용 수신 주소 (전달 메일)

**Files:**
- Create: `lib/press/pressStore.ts`, `lib/press/inbound.ts`, `app/api/inbound/route.ts`, `deploy/cloudflare-email-worker.js`
- Test: `tests/inbound.test.ts`

**Interfaces:**
- Produces:
  - `press_items(id TEXT PK, origin "web"|"mail", user_id NULL|TEXT, agency_code, region, title, url, posted_at, fetched_at, body_text, files_json, dedupe_key UNIQUE)`. 파일은 `data/press/{id}/` 아래에 둔다.
  - `other_mail(id, user_id, subject, from_addr, received_at, body_text, dedupe_key UNIQUE)`
  - `press_done(user_id, press_id, article_id)`
  - `receiveRaw(raw: Buffer, rcpt: string): {stored: "press"|"other"|"ignored"}`
    - `rcpt`의 로컬 부분이 `inbox_token`과 맞아야 한다.
    - 보도자료 판별은 기존 `isPressCandidate`를 쓴다.
    - Message-ID로 중복을 거른다.
  - `POST /api/inbound`: 헤더 `x-inbound-secret`이 `INBOUND_SECRET`과 같아야 한다 (다르면 401). 본문은 원문 MIME, 헤더 `x-rcpt-to`.
  - `purgeOtherMail(now)`: 7일 지난 기타 메일을 지운다. 기사에 쓰인 것은 `press_items`로 옮겨져 있으므로 해당 없다.
  - `listPress(userId, filter: {regions?: string[], q?: string, days: number})`: 공용(web) + 내 메일, 최신순, 각 항목에 `doneArticleId`
  - `getPressItem(userId, id)`: 남의 mail 항목이면 null
  - `createFromPressItem(userId, pressId, length)`: 기존 build 흐름 재사용

- [ ] **Step 1: 실패하는 테스트**
  - 등록 토큰 주소로 보도자료 메일을 보내면 `press`로 저장되고 그 사용자 목록에만 보인다.
  - 모르는 주소는 `ignored`다.
  - 같은 Message-ID를 두 번 보내도 한 건만 저장된다.
  - 네이버 전달 인증 메일(제목에 "자동전달" 포함)은 `other`다.
  - 8일 지난 other는 purge 대상이다.
  - 비밀값이 틀리면 401이다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 워커 스크립트: `message.raw`를 `APP_URL/api/inbound`로 POST하고 `x-rcpt-to`에 `message.to`를 담는다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 사용자 전용 수신 주소`

### Task 8: 기관 홈페이지 수집기

**Files:**
- Create: `lib/crawl/adapter.ts`, `lib/crawl/agencies.ts`, `lib/crawl/runner.ts`, `instrumentation.ts`, `app/api/admin/crawl/route.ts`
- Test: `tests/crawl.test.ts`, 픽스처 `tests/fixtures/crawl/*.html` (실제 사이트에서 받은 목록·본문 HTML)

**Interfaces:**
- Produces:
  - `type AgencySource = {code, name, region, category, listUrl, itemSelector, linkAttr?, titleSelector?, dateSelector?, bodySelector, fileSelector, encoding?, enabledByDefault: boolean, note?}`
  - `parseList(src, html, baseUrl): {title, url, date|null}[]`
  - `parseDetail(src, html, baseUrl): {text, files: {name, url}[]}`
  - `crawlOne(src, fetcher = fetch): Promise<{added: number}>`: 새 글만 저장하고, `dedupe_key = code + url`, 첨부는 kordoc 등으로 본문을 뽑는다.
  - `crawlAll(): Promise<Record<string, {ok: boolean, added?: number, error?: string}>>`: 기관별 try/catch, 기관 사이 1초 간격
  - `crawl_state(code PK, enabled INT, last_ok_at, last_error, fail_since)`
  - `GET /api/admin/crawl`: 상태 목록. `POST {code?, enabled?}`: 켜기·끄기, `POST {run: true}`: 지금 수집
  - `instrumentation.ts register()`: `NEXT_RUNTIME === "nodejs"`이고 `NW_SCHEDULER !== "off"`일 때 매일 07, 10, 13, 16, 19시(KST) 수집, 매일 04시 정리(purge)를 setInterval(1분 틱)로 건다.

- [ ] **Step 1: 실제 사이트 조사.** 이 작업 환경에서 접속되는 기관(신안·무안·영암·해남·장흥·진도·완도·함평·도의회)의 보도자료 게시판 주소와 구조를 찾고, 목록·본문 HTML을 픽스처로 저장한다. 접속이 막힌 기관(도청·목포·경찰청·소방·해경·교육청·강진·영광)은 `enabledByDefault: false`, `note: "국내 서버에서 확인 필요"`로 둔다. 설정은 공개 게시판 구조를 보고 추정해 적는다.
- [ ] **Step 2: 실패하는 테스트**
  - 픽스처별로 `parseList`가 1건 이상과 날짜를 뽑고, `parseDetail`이 본문 50자 이상을 뽑는다.
  - 한 기관 fetch가 실패해도 `crawlAll`이 나머지를 저장하고, 실패 기관의 `fail_since`를 기록한다.
  - 같은 목록을 두 번 수집해도 `added`는 두 번째에 0이다.
- [ ] **Step 3: 실패 확인**
- [ ] **Step 4: 구현.** cheerio를 쓰고, EUC-KR 사이트는 `TextDecoder(encoding)`로 읽는다.
- [ ] **Step 5: 통과 확인 후 커밋** `feat(service): 기관 홈페이지 보도자료 수집`

### Task 9: 보도자료 목록 화면

**Files:**
- Modify: `app/page.tsx`, `components/InboxList.tsx`
- Create: `app/api/press/route.ts`, `app/api/press/[id]/route.ts`, `app/api/press/[id]/files/[n]/route.ts`
- Test: `tests/api.test.ts` 추가, e2e

**Interfaces:**
- Consumes: `listPress`, `getPressItem`, `createFromPressItem`
- Produces:
  - `GET /api/press?days=3&regions=목포,신안&q=`
  - `POST /api/articles {from:"press", pressId, length}`
  - admin은 기존 IMAP 보도자료함을 "내 네이버 메일" 탭으로 계속 본다.

- [ ] **Step 1: 실패하는 테스트**
  - u2가 u1의 mail 항목을 GET하면 404다.
  - regions 필터가 동작한다.
  - `doneArticleId`는 사용자별이다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 화면 구성:
  - 지역 칩 필터 (기본값은 가입 때 고른 지역)
  - 출처 배지 [홈페이지]/[내 메일]
  - "기타 메일" 접힘 칸
  - 남은 건수 표시
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 공용·개인 보도자료 목록`

## S3 무료/유료

### Task 10: 내 문체 학습과 비교

**Files:**
- Create: `lib/style.ts`, `app/style/page.tsx`, `app/api/style/route.ts`, `app/api/articles/[id]/style-preview/route.ts`, `components/CompareView.tsx`
- Modify: `lib/prompts.ts`, `lib/pressDraft.ts`, `app/articles/[id]/page.tsx`
- Test: `tests/style.test.ts`

**Interfaces:**
- Produces:
  - `style_profiles(user_id PK, samples_json, summary_json, updated_at)`
  - `type StyleSummary = {lead: string, endings: string, sentenceLength: string, phrases: string[], headline: string, quotes: string, other: string}`
  - `analyzeStyle(samples: string[]): Promise<StyleSummary>` (pro tier, kind `style_analyze`, 건수에 넣지 않음, 샘플 최소 3편·최대 20편, 각 6000자로 자름)
  - `getStyle(userId)`, `saveStyle(userId, {samples, summary})`
  - `styleBlock(profile): string`: `<내문체>` 요약 + 대표 예문 3편. 프롬프트 규칙은 "형식만 따르고 사실은 가져오지 않는다".
  - 유료 사용자의 보도자료 초안은 문체가 있으면 자동 적용한다.
  - `POST /api/articles/:id/style-preview`: 무료면 `style_trials_used`를 원자적으로 +1 하되 `style_trials` 이하일 때만 성공한다. 유료면 한도 `press` 1건이다. 같은 자료로 pro+문체 초안을 만들어 검증한 뒤 `article.styleDraft`에 저장한다. 문체가 없으면 400 "먼저 내 문체를 등록해 주세요".

- [ ] **Step 1: 실패하는 테스트**
  - 샘플이 2편이면 400이다.
  - 무료 사용자의 4번째 비교는 402다.
  - 동시에 2번 요청하면 1번만 차감된다.
  - u2의 기사로 비교를 요청하면 404다.
  - `styleBlock`에 예문이 3편까지만 들어간다.
  - 초안 프롬프트(user)에 다른 사용자의 샘플 문자열이 없다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - 작업 화면에 [내 문체로 비교해 보기] 버튼과 남은 횟수를 둔다.
  - `CompareView`는 두 칸으로 나란히 보여 주고, 모바일에서는 탭으로 바꾼다. 무료에는 [유료로 계속 쓰기] 버튼을 두고 `/plans`로 보낸다.
  - `/style` 화면은 샘플 붙여넣기·파일 올리기, [문체 분석], 요약 편집으로 구성한다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 내 문체 학습과 무료·내 문체 비교`

### Task 11: 요금 안내와 유료 기능 미리보기

**Files:**
- Create: `app/plans/page.tsx`, `lib/previews.ts` (미리 만든 예시 결과: 홍보기사 1편, 지적기사 1편, 가상 업체·가상 사안), `components/PaidGate.tsx`
- Test: e2e

**Interfaces:**
- Produces: `<PaidGate feature="ad"|"critique">`: 무료 사용자에게는 안내와 예시 결과를, 유료에게는 children을 보인다.

- [ ] **Step 1: e2e**
  - 무료 사용자가 /ad/new에 가면 "유료 기능이에요"와 예시가 보인다.
  - /plans에 무료·유료 비교표와 `price_text`가 보인다.
- [ ] **Step 2–4: 구현과 통과.** 결제(Task 15) 전에는 /plans의 버튼이 "운영자에게 문의" (운영자 이메일 표시)다.
- [ ] **Step 5: 커밋** `feat(service): 요금 안내와 유료 기능 미리보기`

## S4 홍보기사

### Task 12: 홍보기사

**Files:**
- Create: `lib/adDraft.ts`, `lib/adCheck.ts`, `app/ad/new/page.tsx`, `app/api/ad/route.ts`
- Modify: `lib/prompts.ts`, `lib/formatText.ts`, `lib/exportDocx.ts`
- Test: `tests/ad.test.ts`

**Interfaces:**
- Produces:
  - `AD_LABELS = ["[광고]", "[기획]", "[AD]"] as const`
  - `checkAdExpressions(text: string, medical: boolean): string[]`: 최상급·단정 표현 목록("최고", "최초", "유일", "1위", "100%", "완치", "부작용 없", "보장") 일치를 "확인 필요: '…' 표현"으로 돌려준다. `medical`이면 "치료 효과", "전후", "체험", "후기", "완치", "통증 없"을 추가로 본다.
  - `writeAdDraft(sources, {memo, label, medical, style?}): Promise<Draft>`: pro tier. 원고에 없는 효능·수치·가격·수상 주장을 쓰지 말라는 규칙을 둔다. 검증은 기존 `verifyDraft`를 쓴다.
  - `Article.kind = "ad"`, `Article.label`
  - 출력(복사·워드·화면) 제목 앞에 label을 붙인다. 이것은 `formatArticleText`와 `exportDocx`가 담당한다.
  - `POST /api/ad` (multipart: files, pasted, memo, label, medical): `reserve("ad")`

- [ ] **Step 1: 실패하는 테스트**
  - label이 빈 값이거나 목록 밖이면 400이다.
  - `formatArticleText`의 첫 줄이 "[광고] 제목"이다.
  - `checkAdExpressions("국내 최고 수준, 100% 만족")`가 2건이다.
  - medical true일 때 "치료 효과를 보장"이 잡힌다.
  - 무료 사용자는 402다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 표현 점검 결과는 `draft.checkItems` 앞쪽에 넣는다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(service): 홍보기사`

## S5 지적기사

### Task 13: 자료 검색과 사안 후보

**Files:**
- Create: `lib/critique/search.ts`, `lib/critique/issues.ts`, `app/api/critique/search/route.ts`
- Test: `tests/critique.test.ts`

**Interfaces:**
- Produces:
  - `naverSearch(kind: "news"|"blog"|"cafearticle", query: string, display = 20, fetcher = fetch): Promise<{title, link, description, date|null, kind}[]>`: `openapi.naver.com/v1/search/{kind}.json`, 헤더 `X-Naver-Client-Id/Secret`. HTML 태그와 엔티티를 제거한다. 키가 없으면 `BadRequestError("네이버 검색 키가 설정되지 않았어요")`.
  - `gatherMaterials(input: {agency: string, keywords: string, days: number, tips: string, urls: string[], outlet?: string}): Promise<Source[]>`
    - 검색 결과 요약을 Source로 만든다 (label `[뉴스] 제목`, date).
    - 공용 보도자료 중 기관명이 맞는 최근 항목을 Source로 넣는다 (기관 해명용).
    - 제보·URL 메모는 `origin: "paste"`.
    - `outlet`이 있으면 해당 매체 뉴스를 우선 정렬한다.
  - `findIssues(sources): Promise<{issues: {title, summary, sourceIds: number[], kinds: string[], latest: string|null}[]}>`: pro tier, 근거 2건 이상인 것만, 최대 5개
  - `POST /api/critique/search` → `{sessionId, sources, issues}`. 임시 저장 `critique_sessions(id, user_id, json, created_at)`, 24시간 뒤 정리.

- [ ] **Step 1: 실패하는 테스트**
  - `naverSearch`가 `<b>목포</b>&amp;`를 `목포&`로 바꾼다.
  - 키가 없으면 400이다.
  - 근거가 1건뿐인 사안은 버린다.
  - u2가 u1의 sessionId를 쓰면 404다.
- [ ] **Step 2–4: 구현과 통과**
- [ ] **Step 5: 커밋** `feat(service): 지적기사 자료 검색과 사안 후보`

### Task 14: 지적기사 초안과 화면

**Files:**
- Create: `lib/critique/draft.ts`, `app/critique/page.tsx`, `app/api/critique/draft/route.ts`
- Modify: `lib/prompts.ts`, `components/DraftEditor.tsx`
- Test: `tests/critique.test.ts`

**Interfaces:**
- Produces:
  - `writeCritiqueDraft(sources, issue, {length, style?}): Promise<Draft & {agencyQuestions: string[], followUps: string[]}>`
    - 사실 수준 구분 표현을 쓴다.
    - 기관 해명 자료가 있으면 반드시 소개한다.
    - 끝 문단에 "기관 입장(취재 후 기입)" 자리를 둔다.
    - 1차 설계 7장 범죄 규칙을 적용한다.
  - `Draft`에 선택 필드 `agencyQuestions?: string[]`, `followUps?: string[]`
  - `POST /api/critique/draft {sessionId, issueIndex, length}`: `reserve("critique")`, kind `"critique"` 기사로 저장

- [ ] **Step 1: 실패하는 테스트**
  - 초안 결과에 `agencyQuestions`가 1개 이상이다.
  - 저장된 기사 kind는 "critique"다.
  - 무료 사용자는 402다.
- [ ] **Step 2–4: 구현과 통과.** 화면은 3단계다.
  1. 입력: 기관, 키워드, 기간, 제보, URL
  2. 사안 후보 카드 선택
  3. 작업 화면으로 이동. 작업 화면 아래에 질의서와 추가 취재 목록을 보이고 복사할 수 있다.
- [ ] **Step 5: 커밋** `feat(service): 지적기사 초안`

## S6 결제

### Task 15: 토스 정기결제 (키 있을 때만)

**Files:**
- Create: `lib/billing.ts`, `app/api/billing/{start,success,cancel}/route.ts`, `app/plans/success/page.tsx`
- Modify: `instrumentation.ts`, `app/plans/page.tsx`, `app/admin/page.tsx`
- Test: `tests/billing.test.ts` (fetch 스텁)

**Interfaces:**
- Produces:
  - `billing(user_id PK, customer_key, billing_key_enc, amount, next_charge_at, status "active"|"canceled"|"failed", last_error)`
  - `billingEnabled(): boolean`: 두 키가 모두 있어야 true
  - `issueBillingKey(userId, authKey, customerKey)`: `POST https://api.tosspayments.com/v1/billing/authorizations/issue`, Basic 인증 `secretKey:`. 첫 결제 성공 시 `plan="paid"`, `next_charge_at = +1개월`.
  - `chargeDue(now)`: 만기 건 `POST /v1/billing/{billingKey}`. 실패하면 `status="failed"`이고, 3일 유예 후 `plan="free"`.
  - `cancelBilling(userId)`: 다음 결제를 멈추고 기간 끝에 `free`로 바꾼다.
  - 금액은 `config.price_krw` (기본 0 = 결제 버튼 숨김)
  - 빌링키는 `INBOUND_SECRET`에서 파생한 키로 AES-256-GCM 암호화해 저장한다.

- [ ] **Step 1: 실패하는 테스트**
  - 키가 없으면 `/api/billing/start`가 400 "결제가 아직 준비되지 않았어요"다.
  - 발급 성공 스텁 후 plan이 paid가 된다.
  - 결제 실패 3일 뒤 free가 된다.
  - 빌링키 원문이 DB에 없다.
- [ ] **Step 2–4: 구현과 통과**
- [ ] **Step 5: 커밋** `feat(service): 토스 정기결제`

## 배포·운영

### Task 16: 서버 설치·업데이트·백업과 운영 안내서

**Files:**
- Create:
  - `deploy/README.md` (운영자용 한국어 안내)
  - `deploy/install.sh`
  - `deploy/update.sh`
  - `deploy/backup.sh`
  - `deploy/Caddyfile`
  - `deploy/news.service`
  - `.env.example`
  - `app/api/admin/backup/route.ts`
- Modify: `news 1/README.md`, `package.json` (`start`는 `next start -H ${HOST:-127.0.0.1}`, `import-pc` 스크립트 추가)
- Test: `tests/backup.test.ts` (상태 파일 읽기만)

**Interfaces:**
- Produces:
  - `backup.sh`: SQLite `.backup` + `data/` 파일을 tar로 묶고 `openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE`로 암호화해 `BACKUP_DIR`에 둔다. `rclone`이 설정돼 있으면 원격으로 복사하고, 14일치를 남긴다. 성공 시각은 `data/backup-status.json`에 쓴다.
  - `GET /api/admin/backup` → `{lastOkAt, lastError}`
  - 안내서에 담을 내용:
    1. 도메인 구입
    2. Cloudflare 등록과 Email Routing + 워커
    3. 국내 클라우드 서버(우분투) 만들기
    4. `install.sh` 한 줄 실행
    5. `.env` 값 채우기
    6. 첫 가입 = 운영자
    7. 업데이트는 `update.sh`
    8. 백업 복구 방법
    9. 수집 막힌 기관 확인 방법

- [ ] **Step 1: 실패하는 테스트**
  - 상태 파일이 없으면 `lastOkAt: null`이다.
  - member는 403이다.
- [ ] **Step 2–4: 구현과 통과.** `bash -n`으로 스크립트 문법을 검사한다.
- [ ] **Step 5: 커밋** `docs(service): 서버 설치·백업·운영 안내`

### Task 17: 전체 확인

- [ ] `npm test`, `npm run build`, `npm run test:e2e` 모두 통과
- [ ] 1차 PC판 시점에 `pc-v1` 태그를 남겨 푸시
- [ ] 전체 브랜치 검토(코드 리뷰) 후 지적 사항 반영
