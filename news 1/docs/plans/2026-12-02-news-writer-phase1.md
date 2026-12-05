# 기사 작성 프로그램 1차 (보도자료 기사) — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 네이버 메일함(또는 직접 올린 파일)의 보도자료를 전남매일 문체의 기사 초안으로 만들고, 문장마다 원문과 대조해 보여 주는 PC용 웹 앱.

**Architecture:** 저장소 안 `news-writer/` Next.js 앱. 서버 라우트가 IMAP(읽기 전용)으로 메일을 읽고, 첨부(HWP·HWPX·PDF·DOCX)에서 본문을 추출해 Claude API로 초안을 만든 뒤, 코드 검사(수치 대조) + AI 판정으로 문장별 검증한다. 상태는 로컬 SQLite, 계정 정보는 로컬 설정 파일. 2·3차(지적기사·광고·사람들)가 같은 `Source`/`Draft`/검증/화면을 재사용하도록 기사 종류(`kind`)를 처음부터 둔다.

**Tech Stack:** Next.js 15 (App Router, TypeScript), `@anthropic-ai/sdk` + `zod`, `better-sqlite3`, `imapflow` + `mailparser`, `jszip`(HWPX), HWP 5.0 파서(Task 4에서 선정), `pdf-parse`, `mammoth`, `docx`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-news-writer-design.md`

## Global Constraints

- 앱 위치 `news-writer/`. 기존 프로필 페이지 파일은 건드리지 않는다. `news-writer/data/`는 git 제외.
- 화면 문구·오류는 모두 한국어.
- Claude: 모델 `claude-opus-5-5`, `thinking` 생략, 샘플링 파라미터 금지. 초안·검증 `output_config.effort: "high"`. 거절 대비 `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`. SDK 사용법은 `claude-api` 스킬 TypeScript 문서를 따른다(추측 금지).
- 메일: `imap.naver.com:993` TLS. 메일함은 **읽기 전용**(EXAMINE/readOnly로 열기, 플래그·이동·삭제 명령 금지). 메일 주소·비밀번호·키는 설정 파일에만 저장, 응답·로그에는 끝 4자리만.
- 보도자료 후보 판별: 첨부 확장자 `hwp|hwpx|pdf|docx` 있음 OR 제목에 `보도자료|보도 자료|보도참고` OR 발신 주소/도메인이 출입처 목록에 있음. 기본 조회 기간 최근 3일(설정 1~14일).
- 분량: 단신 3~5문장 / 일반 8~12문장 / 상세 15문장 이상. 기본 "일반".
- 자료 본문 최대 20,000자(넘으면 앞부분 사용하고 경고).
- 출력에서 전화번호·이메일·주민번호 형태 자동 가림. 보도자료 담당자 연락처는 기사에 넣지 않음.
- 사건·수사·재판 내용이면 설계 7장 규칙(익명, 무죄추정, 피해자 보호) 적용.
- 검증 표시: `ok` ✓ / `partial` △ / `unsupported` ⚠.

## Review Focus

1. **HWP가 암호화·배포용이거나 손상돼 읽을 수 없음** → 해당 첨부만 "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요" 표시, 나머지 진행. → Task 4 테스트.
2. **메일 로그인 실패(IMAP 꺼짐·앱 비밀번호 오류)** → "네이버 메일 환경설정에서 IMAP 사용을 켜고, 2단계 인증 사용 시 앱 비밀번호를 입력하세요" 안내, 앱 계속 사용 가능. → Task 3 테스트.
3. **보도자료 속 수치를 AI가 바꿔 씀**(1,234억 → 1,243억, 12% → 21%) → ⚠ "출처에 없는 수치". → Task 6 테스트.
4. **같은 메일을 다시 확인** → 중복 후보 없이 "작성됨" 표시 유지. → Task 3·8 테스트.
5. **보도자료에 담당자 전화번호·이메일** → 기사·내보내기 출력에 없음. → Task 1·5 테스트.

---

### Task 1: 앱 뼈대, 공통 타입, 개인정보 가림, 저장소, 설정

**Files:**
- Create: `news-writer/` (create-next-app 결과), `news-writer/lib/types.ts`, `lib/privacy.ts`, `lib/store.ts`, `lib/settings.ts`
- Test: `news-writer/tests/privacy.test.ts`, `tests/store.test.ts`, `tests/settings.test.ts`

**Interfaces:**
- Produces (`lib/types.ts`):
  ```ts
  type ArticleKind = "press" | "critique" | "ad" | "people";   // 1차는 "press"만 사용
  type Length = "short" | "normal" | "long";
  interface Source { id: number; label: string; /* 예 "목포수협 보도자료.hwp" */ origin: "mail" | "upload" | "paste";
    mailUid?: number; fileName?: string; date: string | null; text: string; truncated: boolean; }
  interface Photo { id: string; fileName: string; mime: string; path: string; /* data/photos/... */ caption?: string; }
  interface Sentence { text: string; sourceIds: number[]; status?: "ok" | "partial" | "unsupported"; note?: string; }
  interface Draft { headline: string; subhead: string; lead: Sentence; body: Sentence[]; checkItems: string[]; }
  interface Article { id: string; kind: ArticleKind; agencyId: string | null; title: string; createdAt: string;
    length: Length; sources: Source[]; photos: Photo[]; draft: Draft | null; }
  interface Agency { id: string; name: string; category: AgencyCategory; senders: string[]; aliases: string[]; }
  type AgencyCategory = "행정" | "소방·안전" | "경찰·법조" | "금융" | "의료" | "노동" | "수산·해양" | "기타";
  interface Settings { mailAddress: string; mailPassword: string; naverClientId: string; naverClientSecret: string;
    anthropicApiKey: string; byline: string; styleExamples: string[]; inboxDays: number; }
  ```
- Produces: `maskPII(text: string): string`
- Produces (`lib/store.ts`, DB `process.env.NW_DB_PATH ?? "data/app.db"`): `saveArticle(a)`, `getArticle(id)`, `listArticles(): {id; kind; title; createdAt}[]`, `deleteArticle(id)`, `listAgencies()`, `saveAgency(a)`, `deleteAgency(id)`, `markMailProcessed(uid: number, attachment: string, articleId: string)`, `processedMap(): Record<string /* `${uid}:${attachment}` */, string /* articleId */>`. 첫 실행 시 기본 출입처 목록 시드(목포시, 목포시의회, 전라남도 서부권 기관, 목포소방서, 목포경찰서, 목포해양경찰서, 광주지방법원 목포지원, 광주지방검찰청 목포지청, 광주지방고용노동청 목포지청, 목포지방해양수산청, 목포수협, 목포신협 계열, 목포한국병원·목포중앙병원 등 지역 병원, 지역 금융기관 지점 — 분야 지정, senders 빈 배열).
- Produces (`lib/settings.ts`, 파일 `process.env.NW_SETTINGS_PATH ?? "data/settings.json"`): `getSettings(): Settings`(기본값 `inboxDays: 3`, 나머지 빈 값), `saveSettings(p: Partial<Settings>)`(빈 문자열인 비밀 필드는 기존 값 유지), `publicSettings(): Omit<Settings, secrets> & { mailPassword: string; ... }` — 비밀 4종(`mailPassword`, `naverClientSecret`, `anthropicApiKey`, `naverClientId`)은 `maskKey`(끝 4자리만, 앞은 `•`).

- [ ] **Step 1: 앱 생성** `npx create-next-app@15 news-writer --ts --app --eslint --no-tailwind --src-dir=false --import-alias "@/*"` 후 Tech Stack 패키지와 `vitest`, `@types/better-sqlite3`, `@types/mailparser` 설치. `"test": "vitest run"`. `.gitignore`에 `data/`.
- [ ] **Step 2: 실패 테스트**

```ts
expect(maskPII("담당 김OO 061-270-1234")).toBe("담당 김OO [전화번호]");
expect(maskPII("010.1234.5678")).toBe("[전화번호]");
expect(maskPII("문의 press@mokpo.go.kr")).toBe("문의 [이메일]");
expect(maskPII("900101-1234567")).toBe("[주민번호]");
expect(maskPII("위판액 1,234억원, 2026-12-02")).toBe("위판액 1,234억원, 2026-12-02"); // 날짜·금액은 유지
// store: saveArticle → getArticle 동일; listAgencies() 첫 실행 시 10개 이상, "목포소방서" 포함
// markMailProcessed(42,"a.hwp","art1") → processedMap()["42:a.hwp"] === "art1"
// settings: saveSettings({anthropicApiKey:"sk-ant-abcdef1234"}) → publicSettings().anthropicApiKey === "••••1234"
//           saveSettings({anthropicApiKey:""}) 후 getSettings().anthropicApiKey 그대로
```

- [ ] **Step 3: `npm test` FAIL** → **Step 4: 구현** → **Step 5: PASS**
- [ ] **Step 6: 커밋** `feat(news-writer): 앱 뼈대, 공통 타입, 개인정보 가림, 저장소, 설정`

---

### Task 2: Claude 호출 래퍼

**Files:**
- Create: `news-writer/lib/claude.ts`
- Test: `news-writer/tests/claude.test.ts` (SDK 모킹)

**Interfaces:**
- Consumes: `getSettings().anthropicApiKey`
- Produces:
  ```ts
  claudeJson<T>(opts: { system: string; user: string; schema: z.ZodType<T>; effort: "medium" | "high" }): Promise<T>
  class ClaudeError extends Error { kind: "key" | "refusal" | "parse" | "network" }
  ```
  `client.beta.messages.parse` + `zodOutputFormat(schema)` + Global Constraints 모델·폴백·effort, `max_tokens: 32000`. 키 빈 값 또는 401 → `kind "key"`, 메시지 "설정에서 Claude API 키를 확인하세요". `stop_reason "refusal"` → `"refusal"`, "AI가 이 요청 처리를 거절했습니다". `parsed_output` null → `"parse"`. 연결 오류 → `"network"`.

- [ ] **Step 1: 실패 테스트** — 위 네 경우 각각 kind·메시지 확인; 정상 응답이면 `parsed_output` 반환; 호출 인자에 `model: "claude-opus-5-5"`, `fallbacks: "default"`, `temperature` 없음.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): Claude 호출 래퍼`

---

### Task 3: 네이버 메일 보도자료함 (IMAP 읽기 전용)

**Files:**
- Create: `news-writer/lib/mail.ts`, `news-writer/lib/pressFilter.ts`
- Test: `news-writer/tests/pressFilter.test.ts`, `tests/mail.test.ts` (`ImapClient` 가짜 구현 주입)

**Interfaces:**
- Consumes: `getSettings()`, `listAgencies()`, `processedMap()`
- Produces:
  ```ts
  interface MailAttachment { fileName: string; mime: string; size: number; kind: "doc" | "photo" | "other"; }
  interface InboxItem { uid: number; date: string; from: string; subject: string; agencyId: string | null;
    attachments: MailAttachment[]; processed: Record<string, string>; /* attachment → articleId */ }
  isPressCandidate(m: { subject: string; from: string; attachments: MailAttachment[] }, agencies: Agency[]): boolean
  matchAgency(from: string, agencies: Agency[]): string | null        // senders에 주소 또는 "@도메인" 일치
  listInbox(days?: number, client?: ImapClient): Promise<InboxItem[]>  // 최신순
  fetchMail(uid: number, client?: ImapClient): Promise<{ bodyText: string; files: { fileName: string; mime: string; data: Buffer }[] }>
  class MailAuthError extends Error {}
  interface ImapClient { connect(): Promise<void>; openReadOnly(box: string): Promise<void>;
    searchSince(date: Date): Promise<number[]>; fetchHeaders(uids: number[]): Promise<...>; fetchSource(uid: number): Promise<Buffer>; logout(): Promise<void>; }
  ```
  실제 `ImapClient`는 `imapflow` 어댑터(`mailboxOpen("INBOX", { readOnly: true })`, 본문은 `BODY.PEEK` 계열로 가져와 `\Seen` 불변). 원본은 `mailparser.simpleParser`로 파싱. 첨부 kind: `hwp|hwpx|pdf|docx` → doc, `jpg|jpeg|png|gif` → photo.

- [ ] **Step 1: 실패 테스트**

```ts
expect(isPressCandidate({subject:"[보도자료] 수협 위판", from:"x@y.kr", attachments:[]}, [])).toBe(true);
expect(isPressCandidate({subject:"회의 안내", from:"x@y.kr", attachments:[{fileName:"a.hwp",kind:"doc"} as any]}, [])).toBe(true);
expect(isPressCandidate({subject:"점심", from:"friend@naver.com", attachments:[]}, [])).toBe(false);
expect(matchAgency("press@korea.kr", [{id:"m", senders:["@korea.kr"]} as any])).toBe("m");
// mail.test: 가짜 클라이언트에서 openReadOnly 가 호출되고, 플래그/이동/삭제 메서드는 인터페이스에 없음
// 로그인 실패(가짜가 AUTHENTICATIONFAILED 던짐) → MailAuthError, 메시지에 "IMAP 사용" "앱 비밀번호" 포함
// processedMap 에 "42:a.hwp" 있으면 해당 InboxItem.processed["a.hwp"] === articleId
// 후보 아닌 메일은 목록에서 제외, 결과 최신순
```

- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 네이버 메일 보도자료함 (읽기 전용 IMAP)`

---

### Task 4: 문서 본문 추출 (HWP·HWPX·PDF·DOCX)

**Files:**
- Create: `news-writer/lib/docText.ts`
- Test: `news-writer/tests/docText.test.ts`, 픽스처 `tests/fixtures/sample.hwpx`(테스트에서 jszip으로 생성 가능), `sample.pdf`, `sample.docx`(테스트에서 `docx` 패키지로 생성), `sample.hwp`

**Interfaces:**
- Produces: `extractText(fileName: string, data: Buffer): Promise<{ text: string; truncated: boolean } | { error: string }>` — throw 하지 않음.
- HWPX: zip 안 `Contents/section*.xml`의 `<hp:t>` 텍스트를 문단 순서대로, 표 셀은 탭으로 구분. HWP: npm의 HWP 5.0 파서 후보(예: `hwp.js`, `node-hwp`)를 `sample.hwp`로 비교해 문단·표 텍스트가 가장 온전한 것을 고르고 선택 이유를 커밋 메시지에 적는다. 암호화·배포용·손상 → `{ error: "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요." }`. PDF 텍스트가 비면(스캔 이미지) `{ error: "글자가 없는 PDF(스캔본)입니다. 텍스트를 붙여넣어 주세요." }`. 공백 정리 후 20,000자 초과 시 자르고 `truncated: true`. 미지원 확장자 → `{ error: "지원하지 않는 파일 형식입니다 (hwp, hwpx, pdf, docx)" }`.
- `sample.hwp`: 선택 후보 패키지의 테스트 자산에 있는 HWP 파일을 사용(라이선스 확인). 구할 수 없으면 이 픽스처 테스트를 `it.todo`로 두고, 사용자에게 실제 보도자료 HWP 1건을 요청한다고 보고.

- [ ] **Step 1: 실패 테스트** — 각 형식에서 알려진 문장 포함; HWPX 표 셀 탭 구분; 25,000자 문서 → 길이 20,000, truncated true; 깨진 버퍼 `.hwp` → 위 오류 문구; 빈 PDF → 스캔본 문구; `.xlsx` → 미지원 문구.
- [ ] **Step 2: FAIL** → **Step 3: 구현(HWP 파서 비교 포함)** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 한글·PDF·워드 본문 추출`

---

### Task 5: 보도자료 기사 초안

**Files:**
- Create: `news-writer/lib/prompts.ts`, `news-writer/lib/pressDraft.ts`
- Test: `news-writer/tests/pressDraft.test.ts` (`claudeJson` 모킹)

**Interfaces:**
- Consumes: `claudeJson`, `maskPII`, `getSettings()`(byline, styleExamples), `Source`, `Draft`, `Length`
- Produces: `writePressDraft(sources: Source[], opts: { length: Length; agencyName: string | null; memo?: string }): Promise<Draft>`
- `PRESS_SYSTEM`(prompts.ts): 설계 6.2·7장 규칙 그대로 + 지역 일간지 스트레이트 기사체, 제목 30자 이내, 부제 1줄, 리드 1~2문장(누가·언제·무엇을), 분량 규칙, 홍보성 수식어는 사실 서술로, 담당자 인용은 원문 그대로 따옴표, 연락처 금지, 각 문장에 근거 자료 번호, 보도자료로 불분명한 점은 `checkItems`. 문체 예시가 있으면 user 메시지 앞부분에 `<문체예시>`로 넣고 "형식과 어조만 참고, 내용은 사용 금지" 명시.
- 후처리(코드): 모든 문자열 `maskPII`; 없는 sourceId 제거; 빈 문장 제거; 분량 범위를 크게 벗어나면(단신인데 8문장 이상 등) `checkItems`에 "요청 분량과 다릅니다" 추가.

- [ ] **Step 1: 실패 테스트** — 모킹 응답 sourceId 9 → 제거; 문장에 "061-270-1234" → "[전화번호]"; 문체 예시 있으면 claudeJson의 `user`에 `<문체예시>` 포함, 없으면 미포함; length "short"인데 본문 9문장 → checkItems 경고; effort "high".
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 보도자료 기사 초안 작성`

---

### Task 6: 문장 검증

**Files:**
- Create: `news-writer/lib/verify.ts` (`VERIFY_SYSTEM`을 prompts.ts에 추가)
- Test: `news-writer/tests/verify.test.ts`

**Interfaces:**
- Consumes: `claudeJson`, `Draft`, `Source`
- Produces: `numbersIn(text: string): string[]` — 금액·비율·인원·날짜 숫자 추출, 쉼표 제거(`"1,234억"` → `"1234"`, `"12.5%"` → `"12.5"`).
- Produces: `precheck(s: Sentence, sources: Source[]): Sentence | null` — sourceIds 비면 unsupported "출처 없음"; `numbersIn(s.text)` 중 인용 자료들의 `numbersIn(text)`에 없는 값이 있으면 unsupported "출처에 없는 수치: {값}"; 통과 시 null.
- Produces: `verifyDraft(draft: Draft, sources: Source[]): Promise<Draft>` — precheck 통과한 리드·본문 문장만 Claude 판정(`{index, status, note}[]`, effort "high"), 누락은 partial "검증 결과 없음". 제목·부제도 precheck(수치)만 적용.

- [ ] **Step 1: 실패 테스트**

```ts
expect(numbersIn("위판액 1,234억원, 전년 대비 12.5% 증가")).toEqual(["1234","12.5"]);
expect(precheck({text:"위판액은 1,243억원이다.", sourceIds:[1]}, [{id:1, text:"위판액 1,234억원"} as any])?.note).toBe("출처에 없는 수치: 1243");
expect(precheck({text:"21% 늘었다.", sourceIds:[1]}, [{id:1, text:"12% 증가"} as any])?.status).toBe("unsupported");
expect(precheck({text:"1,234억원을 기록했다.", sourceIds:[1]}, [{id:1, text:"1234억원"} as any])).toBeNull();
expect(precheck({text:"행사가 열렸다.", sourceIds:[]}, [])?.note).toBe("출처 없음");
// verifyDraft: precheck 실패 문장은 Claude 입력에 없음, 판정 누락 → partial
```

- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 문장별 원문 대조 검증`

---

### Task 7: 서버 API

**Files:**
- Create: `news-writer/app/api/settings/route.ts`, `app/api/settings/test/route.ts`, `app/api/agencies/route.ts`, `app/api/agencies/[id]/route.ts`, `app/api/inbox/route.ts`, `app/api/articles/route.ts`, `app/api/articles/[id]/route.ts`, `app/api/articles/[id]/verify/route.ts`, `app/api/articles/[id]/photos/[photoId]/route.ts`, `news-writer/lib/errors.ts`, `news-writer/lib/createFromPress.ts`
- Test: `news-writer/tests/api.test.ts`, `tests/createFromPress.test.ts`

**Interfaces:**
- Produces (`lib/createFromPress.ts`): `createFromMail(uid: number, attachment: string, length: Length): Promise<Article>` — `fetchMail` → 해당 첨부 `extractText`(+ 메일 본문을 두 번째 Source로) → 사진 첨부는 `data/photos/{articleId}/`에 저장해 `photos` → `writePressDraft` → `verifyDraft` → `saveArticle` → `markMailProcessed`. 첨부가 doc이 아니면(본문만 있는 메일) attachment `"(본문)"`으로 메일 본문만 사용. 추출 오류면 Article 만들지 않고 오류 반환.
- Produces: `createFromUpload(files: {fileName; data: Buffer}[], pasted: string, length: Length, agencyId: string | null): Promise<Article>` — doc 파일과 붙여넣은 텍스트가 Source들, 사진 파일은 photos.
- 라우트: `GET/PUT /api/settings`(publicSettings 반환), `POST /api/settings/test` body `{target: "mail"|"anthropic"}` → `{ok, message}`; `GET/POST /api/agencies`, `PUT/DELETE /api/agencies/[id]`; `GET /api/inbox?days=` → `InboxItem[]`; `POST /api/articles` (JSON `{from:"mail", uid, attachment, length}` 또는 multipart 업로드) → `Article`; 여러 건은 화면이 순차 호출; `GET /api/articles`, `GET/PUT/DELETE /api/articles/[id]`(PUT은 draft·title·agencyId 수정); `POST .../verify` → 재검증; `GET .../photos/[photoId]` → 파일 다운로드.
- `lib/errors.ts` `toResponse(e)`: `MailAuthError`·`ClaudeError(key)` → 400 + 한국어 안내; `refusal` → 422; 추출 오류 → 422 + 해당 문구; 없는 id → 404 "기사를 찾을 수 없습니다"; 나머지 500 "처리 중 오류가 발생했습니다." 원본 오류는 서버 콘솔에만, 비밀값 제외.

- [ ] **Step 1: 실패 테스트** — 설정 GET 응답에 원래 비밀 문자열 없음; createFromMail 성공 시 `markMailProcessed` 호출·사진 파일 저장; 추출 오류 → 422 + "PDF로 저장" 문구, Article 미저장; inbox에서 MailAuthError → 400 + "IMAP" 문구; 없는 기사 404.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 설정·출입처·보도자료함·기사 API`

---

### Task 8: 화면

**Files:**
- Create: `news-writer/app/layout.tsx`(상단 메뉴), `app/page.tsx`(보도자료함), `app/upload/page.tsx`(파일 올리기), `app/articles/page.tsx`, `app/articles/[id]/page.tsx`(작업 화면), `app/agencies/page.tsx`, `app/settings/page.tsx`, `app/globals.css`
- Create: `news-writer/components/InboxList.tsx`, `DropZone.tsx`, `DraftEditor.tsx`, `SourcePanel.tsx`, `PhotoStrip.tsx`, `LengthPicker.tsx`
- Test: `news-writer/tests/e2e.spec.ts` (Playwright, API 라우트를 `page.route`로 모킹)

**Interfaces:**
- Consumes: Task 7 API.
- 상단 메뉴: 보도자료함 / 파일 올리기 / 저장된 기사 / 출입처 / 설정. 메일·Claude 미설정이면 상단 배너 "설정에서 메일 계정과 Claude API 키를 먼저 입력하세요".
- 보도자료함: 설계 4장 스케치처럼 체크박스 목록(출입처·제목·첨부 아이콘·시간, 작성됨 표시는 클릭 시 해당 기사로), 상단 [새 보도자료 확인]·기간 선택, 하단 분량 선택 + [선택한 보도자료로 기사 초안 만들기]. 여러 건은 순차 처리하며 "3/7 작성 중" 진행 표시, 실패 건은 사유와 함께 목록에 남김.
- 작업 화면: 설계 6.1 스케치. 문장 단위 편집, 문장 끝 `[1]` 배지 + ✓△⚠ 아이콘(note 툴팁), 문장 클릭 → `SourcePanel`에서 근거 구간 강조·스크롤(문장 텍스트의 핵심어로 원문 위치 찾기), `checkItems` 목록, `PhotoStrip` 썸네일 + [사진 저장], [다시 검증] [저장] [워드] [복사(송고용)] [복사(검토용)].
- 설정: 항목별 입력 + [연결 확인], 문체 예시 여러 개 붙여넣기/삭제, IMAP 켜는 방법 안내 문구.
- 출입처: 표 형태 추가·수정·삭제(이름, 분야, 발신 주소/도메인 여러 개, 별칭).
- 390px 폭에서 두 칸이 세로로 쌓이고 가로 스크롤 없음.

- [ ] **Step 1: 실패 테스트(Playwright)** — 보도자료함 목록 표시 → 2건 체크 → 초안 만들기 → 진행 표시 후 첫 기사 화면 이동; ⚠ 문장 아이콘 표시; 문장 클릭 시 해당 자료 강조 클래스; 미설정 배너 표시; 390px에서 `scrollWidth <= clientWidth`.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS** (`npx playwright test --trace off`)
- [ ] **Step 5: 커밋** `feat(news-writer): 보도자료함·작업 화면·설정·출입처 화면`

---

### Task 9: 내보내기

**Files:**
- Create: `news-writer/lib/exportText.ts`, `lib/exportDocx.ts`, `app/api/articles/[id]/export/route.ts`
- Test: `news-writer/tests/export.test.ts`

**Interfaces:**
- Produces: `draftToText(a: Article, opts: { withMarks: boolean }): string` — 제목·부제·리드·본문·바이라인(`{byline} 기자`) + (withMarks일 때) 출처 번호와 하단 출처 목록·확인 필요 사항. `withMarks:false`는 송고용(번호·목록 없음).
- Produces: `draftToDocx(a: Article): Promise<Buffer>` — 검토용 구성, ⚠ 문장 노란 형광.
- `GET .../export?format=docx|txt&marks=0|1` → 파일명 `{출입처 또는 기사}_{YYYYMMDD}.docx`.

- [ ] **Step 1: 실패 테스트** — 송고용 텍스트에 `[1]` 없음·바이라인 있음; 검토용에 출처 목록 있음; docx 버퍼 `PK` 시작, `word/document.xml`에 제목 포함; 출력에 전화번호 패턴 없음.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: 커밋** `feat(news-writer): 워드·텍스트 내보내기`

---

### Task 10: 설명서와 최종 점검

**Files:**
- Create: `news-writer/README.md`
- Modify: 루트 `README.md` 맨 아래 "부록: news-writer 폴더" 한 줄

- [ ] **Step 1: README(한국어, 비개발자용)** — ① Node.js LTS 설치 ② 네이버 메일 환경설정 → POP3/IMAP 설정 → IMAP 사용, 2단계 인증 시 앱 비밀번호 만들기 ③ Anthropic 콘솔 API 키·결제 ④ `news-writer` 폴더에서 `npm install` → `npm run build` → `npm start` → `http://localhost:3000` ⑤ 설정 입력·[연결 확인] ⑥ 출입처 발신 주소 등록하면 자동 분류된다는 안내 ⑦ 문체 예시 넣는 법 ⑧ "⚠ 문장은 반드시 직접 확인" ⑨ 기사 1편 예상 비용(실측 후 기입).
- [ ] **Step 2: 전체 검사** — `npm test` 전부 PASS, `npm run build` 성공, Playwright PASS.
- [ ] **Step 3: 실제 연결 점검(사용자 PC에서, 사용자와 함께)** — 실제 메일함 목록·HWP 1건으로 끝까지 실행, 토큰 사용량으로 비용 계산해 README ⑨ 채우기. 이 클라우드 환경에서는 네이버 메일·전남매일에 접속할 수 없으므로, 할 수 없으면 건너뛰었다고 보고.
- [ ] **Step 4: 커밋 & 푸시** `docs(news-writer): 설치·사용 설명서`
