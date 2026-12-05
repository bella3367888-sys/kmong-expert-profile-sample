import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createRequire } from "node:module";
import type { Browser, Page } from "playwright";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");
const BASE = "http://127.0.0.1:3123";

const configured = { mail: true, anthropic: true, naver: false };
const settings = (c = configured) => ({
  mailAddress: "me@naver.com", mailPassword: "••••1234", naverClientId: "", naverClientSecret: "", anthropicApiKey: "••••9999",
  byline: "홍길동", styleExamples: [], inboxDays: 3, configured: c,
});
const inbox = [
  { uid: 11, date: "2026-12-02T01:00:00.000Z", from: "a@suhyup.kr", subject: "[보도자료] 목포수협 위판액 역대 최고", agencyId: null,
    attachments: [{ fileName: "위판.hwp", mime: "", size: 100, kind: "doc" }, { fileName: "사진.jpg", mime: "", size: 100, kind: "photo" }], processed: {} },
  { uid: 12, date: "2026-12-02T00:00:00.000Z", from: "b@mokpo.go.kr", subject: "[보도자료] 해양관광 계획", agencyId: null,
    attachments: [{ fileName: "관광.pdf", mime: "", size: 100, kind: "doc" }], processed: {} },
];
const article = {
  id: "art-1", kind: "press", agencyId: null, title: "목포수협 위판액 1,234억", createdAt: "2026-12-02T02:00:00.000Z", length: "normal",
  sources: [
    { id: 1, label: "위판.hwp", origin: "mail", date: "2026-12-02", text: "목포수협의 올해 위판액은 1,234억원으로 역대 최고다.", truncated: false },
    { id: 2, label: "메일 본문", origin: "mail", date: "2026-12-02", text: "보도자료를 보냅니다.", truncated: false },
  ],
  photos: [{ id: "p1", fileName: "사진.jpg", mime: "image/jpeg", path: "photos/art-1/p1.jpg" }],
  draft: {
    headline: "목포수협 위판액 1,234억", subhead: "역대 최고 실적",
    lead: { text: "목포수협의 올해 위판액이 1,234억원을 기록했다.", sourceIds: [1], status: "ok" },
    body: [
      { text: "역대 최고 실적이다.", sourceIds: [1], status: "ok" },
      { text: "전년보다 30% 늘었다.", sourceIds: [1], status: "unsupported", note: "출처에 없는 수치: 30" },
    ],
    checkItems: ["전년 대비 증가율 확인 필요"],
  },
};

const me = (role = "admin", plan = "paid") => ({
  user: { id: "u1", email: "a@x.kr", name: "홍길동", outlet: "전남매일", regions: ["목포"], phone: "", role, status: "active", plan,
    inboxToken: "abc123defg", inboxAddress: "abc123defg@in.example.kr", styleTrialsUsed: 0, createdAt: "2026-12-01" },
  usage: { plan, period: plan === "free" ? "day" : "month", pressLeft: 4, adLeft: null, critiqueLeft: null, styleTrialsLeft: plan === "free" ? 3 : null },
});

const press = {
  items: [
    { id: "pr1", origin: "web", agencyCode: "muan", region: "무안", title: "무안군, 한랭질환 예방 나서", url: "https://www.muan.go.kr/x", from: "무안군청",
      postedAt: "2026-12-02T06:00:00.000Z", fetchedAt: "2026-12-02T06:10:00.000Z", snippet: "무안군은 겨울철 한파로…", files: [{ index: 0, name: "붙임.hwp", kind: "doc" }], doneArticleId: null },
    { id: "pr2", origin: "mail", agencyCode: null, region: null, title: "[보도자료] 수협 위판액", url: null, from: "a@suhyup.kr",
      postedAt: "2026-12-02T05:00:00.000Z", fetchedAt: "2026-12-02T05:00:00.000Z", snippet: "위판액 1,234억", files: [], doneArticleId: "art-9" },
  ],
  other: [{ id: "o1", subject: "[네이버 메일] 자동전달 설정 확인", from: "mail@naver.com", receivedAt: "2026-12-02T01:00:00.000Z", bodyText: "확인 https://mail.naver.com/confirm" }],
  usage: { plan: "free", period: "day", pressLeft: 4, adLeft: null, critiqueLeft: null, styleTrialsLeft: 3 },
};

async function mockApi(page: Page, opts: { configured?: typeof configured; role?: string; plan?: string } = {}) {
  await page.context().addCookies([{ name: "nw_session", value: "fake", url: BASE }]);
  let created = 0;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const m = route.request().method();
    const p = url.pathname;
    const ok = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (p === "/api/auth/me") return ok(me(opts.role, opts.plan));
    if (p === "/api/settings") return ok(settings(opts.configured));
    if (p === "/api/inbox") return ok(inbox);
    if (p === "/api/press") return ok(press);
    if (p === "/api/press/digest") return ok({ window: { from: "2026-12-02T05:00:00.000Z", to: "2026-12-03T05:00:00.000Z" }, total: 2,
      groups: [{ name: "무안군청", region: "무안", items: [{ id: "pr1", origin: "web", title: "무안군, 한랭질환 예방 나서", region: "무안", postedAt: "2026-12-02T06:00:00.000Z", snippet: "겨울철", doneArticleId: null }] },
        { name: "목포수협", region: null, items: [{ id: "pr2", origin: "mail", title: "[보도자료] 수협 위판액", region: null, postedAt: "2026-12-02T05:00:00.000Z", snippet: "위판", doneArticleId: null }] }] });
    if (p === "/api/critique/search") return ok({ sessionId: "s1", sources: [{ id: 1, label: "[뉴스] 정류장 의자 고장", origin: "web", date: "2026-12-01", text: "t", truncated: false }, { id: 2, label: "[제보] 기자가 입력한 제보", origin: "paste", date: null, text: "t", truncated: false }],
      issues: [{ title: "정류장 온열의자 고장 잇따라", summary: "설치 1년 만에 고장", sourceIds: [1, 2], kinds: ["뉴스", "제보"], latest: "2026-12-01" }] });
    if (p === "/api/critique/draft") return ok({ ...article, id: "cr-2", kind: "critique" });
    if (p === "/api/critique/auto") return ok({ article: { ...article, id: "cr-1", kind: "critique", draft: { ...article.draft, agencyQuestions: ["경위는?"] } }, otherIssues: [{ title: "두 번째 사안", summary: "요약" }], sessionId: "s1" });
    if (p === "/api/ad" && m === "POST") return ok({ ...article, id: "ad-1", kind: "ad", label: "[광고]" });
    if (p === "/api/admin/backup") return ok({ lastOkAt: "2026-12-02T18:00:00Z", lastError: null });
    if (p === "/api/phone") return ok({ enabled: true, urls: [{ kind: "wifi", url: "http://192.168.0.23:3000", qr: "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'></svg>" }] });
    if (p === "/api/plans") return ok({ free_daily_press: 5, style_trials: 3, paid_monthly_press: 300, paid_monthly_ad: 60, paid_monthly_critique: 30, price_text: "월 2만원으로 모든 기능", contact_text: "운영자 010-0000-0000", price_krw: 0, canPay: false });
    if (p === "/api/style") return ok({ samples: ["기사 하나"], summary: { lead: "날짜로 시작", endings: "~했다", sentenceLength: "짧게", phrases: ["이에 따라"], headline: "주어+동사", quotes: "큰따옴표", other: "" } });
    if (p === "/api/admin/users") return ok({ users: [{ id: "u2", email: "kim@x.kr", name: "김기자", outlet: "목포일보", regions: ["목포"], phone: "010-1111-2222", role: "member", status: "pending", plan: "free", createdAt: "2026-12-02T01:00:00Z", monthCostUsd: 0.42, monthCount: 3 }], monthTotalUsd: 12.3 });
    if (p === "/api/admin/config") return ok({ free_daily_press: 5, paid_monthly_press: 300, paid_monthly_ad: 60, paid_monthly_critique: 30, style_trials: 3, monthly_cost_cap_usd: 200, price_krw: 0, price_text: "월 2만원", contact_text: "" });
    if (p === "/api/admin/crawl") return ok([{ code: "muan", name: "무안군청", region: "무안", verified: true, enabled: true, note: null, listUrl: "https://www.muan.go.kr/x", lastOkAt: "2026-12-02T01:00:00Z", lastError: null, failSince: null },
      { code: "mokpo", name: "목포시청", region: "목포", verified: false, enabled: false, note: "국내 서버에서 게시판 주소·구조 확인 필요 (해외 접속 차단으로 미확인)", listUrl: "https://www.mokpo.go.kr/x", lastOkAt: null, lastError: null, failSince: null }]);
    if (p === "/api/agencies") return ok([]);
    if (p === "/api/articles" && m === "POST") {
      created++;
      return ok({ ...article, id: `art-${created}` });
    }
    if (p.startsWith("/api/articles/") && p.includes("/photos/")) return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.alloc(0) });
    if (p.endsWith("/style-preview")) return ok({ ...article, styleDraft: { ...article.draft, headline: "목포수협이 1,234억 위판고를 올렸다" } });
    if (p.startsWith("/api/articles/")) return ok(article);
    if (p === "/api/articles") return ok([]);
    return route.fulfill({ status: 404, body: "{}" });
  });
}

describe("가입과 승인 (실제 서버)", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch(); });
  afterAll(async () => { await browser.close(); });

  it("로그인 없이 열면 로그인 화면으로 간다", async () => {
    const page = await browser.newPage();
    await page.goto(BASE + "/articles");
    await page.waitForURL("**/login");
    await page.close();
  });

  it("첫 가입자는 운영자로 바로 들어가고, 둘째 가입자는 승인 대기 화면을 본다", async () => {
    const page = await browser.newPage();
    const fill = async (email: string) => {
      await page.goto(BASE + "/signup");
      await page.getByLabel("이메일").fill(email);
      await page.getByLabel("비밀번호 (8자 이상)").fill("password123");
      await page.getByLabel("이름").fill("홍길동");
      await page.getByLabel("소속 매체").fill("전남매일");
      await page.getByRole("button", { name: "목포" }).click();
      await page.getByRole("button", { name: "가입 신청" }).click();
    };
    await fill("first@x.kr");
    await page.waitForURL(BASE + "/");
    await page.getByText("더보기").click();
    await page.getByRole("link", { name: "운영자" }).waitFor();
    await page.getByRole("button", { name: "로그아웃" }).click();
    await page.waitForURL("**/login");
    await fill("second@x.kr");
    await page.waitForURL("**/pending");
    await page.getByText("승인을 기다리고 있어요").waitFor();
    await page.close();
  });
});

describe("화면", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch(); });
  afterAll(async () => { await browser.close(); });

  it("보도자료함에서 2건을 골라 초안을 만들면 첫 기사 화면으로 간다", async () => {
    const page = await browser.newPage();
    await mockApi(page);
    await page.goto(BASE + "/");
    await page.getByRole("tab", { name: "내 네이버 메일" }).click();
    await page.getByText("목포수협 위판액 역대 최고").waitFor();
    await page.getByRole("checkbox", { name: /위판\.hwp/ }).check();
    await page.getByRole("checkbox", { name: /관광\.pdf/ }).check();
    await page.getByRole("button", { name: "선택한 보도자료로 기사 초안 만들기" }).click();
    await page.waitForURL("**/articles/art-1");
    await page.getByText("목포수협의 올해 위판액이 1,234억원을 기록했다.").waitFor();
    await page.close();
  });

  it("보도자료 목록: 출처 배지·작성됨·기타 메일 링크, 선택해서 초안 만들기", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member" });
    await page.goto(BASE + "/");
    await page.getByText("무안군, 한랭질환 예방 나서").waitFor();
    await page.getByText("홈페이지", { exact: true }).waitFor();
    await page.getByText("내 메일", { exact: true }).waitFor();
    await expect(page.getByRole("link", { name: "작성됨" }).getAttribute("href")).resolves.toBe("/articles/art-9");
    await page.getByText(/오늘 남은 기사/).waitFor();
    await page.getByText(/기타 메일 1통/).click();
    await expect(page.getByRole("link", { name: "https://mail.naver.com/confirm" }).count()).resolves.toBe(1);
    await page.getByRole("button", { name: "내 기사로" }).first().click();
    await page.waitForURL("**/articles/art-1");
    await page.close();
  });

  it("작업 화면: ⚠ 표시, 문장 클릭 시 근거 강조, 사진", async () => {
    const page = await browser.newPage();
    await mockApi(page);
    await page.goto(BASE + "/articles/art-1");
    const bad = page.locator("[data-sentence]", { hasText: "전년보다 30% 늘었다." });
    await bad.waitFor();
    await expect(bad.locator("[data-status='unsupported']").count()).resolves.toBe(1);
    await expect(bad.getAttribute("title")).resolves.toContain("출처에 없는 수치: 30");
    await page.locator("[data-sentence]", { hasText: "역대 최고 실적이다." }).click();
    await expect(page.locator("[data-source-id='1']").getAttribute("class")).resolves.toContain("active");
    await expect(page.locator("[data-source-id='2']").getAttribute("class")).resolves.not.toContain("active");
    await expect(page.getByRole("link", { name: /사진 저장/ }).count()).resolves.toBe(1);
    await page.getByText("전년 대비 증가율 확인 필요").waitFor();
    await page.close();
  });

  it("설정이 안 됐으면 배너를 보여 준다", async () => {
    const page = await browser.newPage();
    await mockApi(page, { configured: { mail: false, anthropic: false, naver: false } });
    await page.goto(BASE + "/");
    await page.getByText("설정에서 Claude API 키를 먼저 입력하세요").waitFor();
    await page.close();
  });

  it("휴대폰 폭에서 작업 화면은 [기사]/[원문] 탭으로 바뀐다", async () => {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    await mockApi(page);
    await page.goto(BASE + "/articles/art-1");
    await page.getByText("목포수협의 올해 위판액이 1,234억원을 기록했다.").waitFor();
    await expect(page.locator("[data-source-id='1']").isVisible()).resolves.toBe(false);
    await page.getByRole("tab", { name: "원문" }).click();
    await expect(page.locator("[data-source-id='1']").isVisible()).resolves.toBe(true);
    await expect(page.getByText("목포수협의 올해 위판액이 1,234억원을 기록했다.").isVisible()).resolves.toBe(false);
    await page.close();
  });

  it("무료 회원: 내 문체 비교 → 나란히 보기와 유료 안내", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member", plan: "free" });
    await page.goto(BASE + "/articles/art-1");
    await page.getByRole("button", { name: "내 문체로 비교해 보기 (체험 3회 남음)" }).click();
    await page.getByText("목포수협이 1,234억 위판고를 올렸다").waitFor();
    await page.getByText("무료 초안 (일반 기사체)").waitFor();
    await expect(page.getByRole("link", { name: "유료로 계속 쓰기" }).getAttribute("href")).resolves.toBe("/plans");
    await page.close();
  });

  it("무료 회원: 홍보기사·지적기사는 예시와 유료 안내, 요금 안내 표", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member", plan: "free" });
    await page.goto(BASE + "/ad/new");
    await page.getByText("유료 기능이에요.").waitFor();
    await page.getByText(/바다향 횟집, 목포 평화광장 앞/).waitFor();
    await page.goto(BASE + "/critique");
    await page.getByText("유료 기능이에요.").waitFor();
    await page.getByText("기관 질의서", { exact: true }).waitFor();
    await page.goto(BASE + "/plans");
    await page.getByText("월 2만원으로 모든 기능").waitFor();
    await page.getByText("하루 5건 · 일반 기사체").waitFor();
    await page.getByText("유료로 바꾸려면 운영자에게 문의해 주세요.").waitFor();
    await page.getByText("연락처: 운영자 010-0000-0000").waitFor();
    await page.close();
  });

  it("유료 회원: 광고 원고를 붙여넣고 홍보기사를 만든다", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member", plan: "paid" });
    await page.goto(BASE + "/ad/new");
    await page.getByLabel("또는 광고 원고 붙여넣기").fill("바다향 횟집 개업");
    await expect(page.getByLabel("표시 문구").inputValue()).resolves.toBe("[광고]");
    await page.getByRole("button", { name: "홍보기사 만들기" }).click();
    await page.waitForURL("**/articles/ad-1");
    await page.close();
  });

  it("지적기사: 이름만 넣으면 초안과 다른 사안이 나온다", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member", plan: "paid" });
    await page.goto(BASE + "/critique");
    await page.getByLabel("지자체나 출입처 이름").fill("목포수협");
    await page.getByRole("button", { name: "지적기사 만들기" }).click();
    await page.getByText("근거 기록 2건 · 반론 질문 1개").waitFor();
    await page.getByText("두 번째 사안").waitFor();
    await page.getByRole("link", { name: /초안 열기/ }).click();
    await page.waitForURL("**/articles/cr-1");
    await page.close();
  });

  it("2시 모음: 기관별 묶음과 선택해서 초안 만들기", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member" });
    await page.goto(BASE + "/digest");
    await page.getByRole("heading", { name: /오후 2시 보도자료 모음/ }).waitFor();
    await page.getByRole("button", { name: "어제" }).click();
    await page.getByRole("heading", { name: /무안군청/ }).waitFor();
    await page.getByRole("checkbox", { name: "[보도자료] 수협 위판액" }).check();
    await page.getByRole("button", { name: "선택한 보도자료로 기사 초안 만들기" }).click();
    await page.waitForURL("**/articles/art-1");
    await page.close();
  });

  it("일반 회원에게는 운영자·설정 메뉴가 없다", async () => {
    const page = await browser.newPage();
    await mockApi(page, { role: "member" });
    await page.goto(BASE + "/articles");
    await page.getByRole("link", { name: "저장된 기사" }).waitFor();
    await expect(page.getByRole("link", { name: "운영자" }).count()).resolves.toBe(0);
    await expect(page.getByRole("link", { name: /설정/ }).count()).resolves.toBe(0);
    await page.close();
  });

  it("휴대폰 폭(390px)에서 가로 스크롤이 없다", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page);
    for (const url of ["/", "/articles/art-1", "/settings", "/upload", "/agencies", "/account", "/login", "/signup", "/style", "/admin", "/admin/config", "/admin/crawl", "/admin/backup", "/plans", "/ad/new", "/critique", "/digest", "/phone"]) {
      await page.goto(BASE + url);
      await page.waitForLoadState("load");
      await page.waitForTimeout(800);
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(sw, url).toBeLessThanOrEqual(cw);
    }
    await page.close();
  });
});
