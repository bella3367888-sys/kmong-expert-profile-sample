import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createRequire } from "node:module";
import type { Browser, Page } from "playwright";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");
const BASE = "http://localhost:3123";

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

async function mockApi(page: Page, opts: { configured?: typeof configured } = {}) {
  let created = 0;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const m = route.request().method();
    const p = url.pathname;
    const ok = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (p === "/api/settings") return ok(settings(opts.configured));
    if (p === "/api/inbox") return ok(inbox);
    if (p === "/api/agencies") return ok([]);
    if (p === "/api/articles" && m === "POST") {
      created++;
      return ok({ ...article, id: `art-${created}` });
    }
    if (p.startsWith("/api/articles/") && p.includes("/photos/")) return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.alloc(0) });
    if (p.startsWith("/api/articles/")) return ok(article);
    if (p === "/api/articles") return ok([]);
    return route.fulfill({ status: 404, body: "{}" });
  });
}

describe("화면", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch(); });
  afterAll(async () => { await browser.close(); });

  it("보도자료함에서 2건을 골라 초안을 만들면 첫 기사 화면으로 간다", async () => {
    const page = await browser.newPage();
    await mockApi(page);
    await page.goto(BASE + "/");
    await page.getByText("목포수협 위판액 역대 최고").waitFor();
    await page.getByRole("checkbox", { name: /위판\.hwp/ }).check();
    await page.getByRole("checkbox", { name: /관광\.pdf/ }).check();
    await page.getByRole("button", { name: "선택한 보도자료로 기사 초안 만들기" }).click();
    await page.waitForURL("**/articles/art-1");
    await page.getByText("목포수협의 올해 위판액이 1,234억원을 기록했다.").waitFor();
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
    await page.getByText("설정에서 메일 계정과 Claude API 키를 먼저 입력하세요").waitFor();
    await page.close();
  });

  it("휴대폰 폭(390px)에서 가로 스크롤이 없다", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page);
    for (const url of ["/", "/articles/art-1", "/settings", "/upload", "/agencies"]) {
      await page.goto(BASE + url);
      await page.waitForLoadState("networkidle");
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(sw, url).toBeLessThanOrEqual(cw);
    }
    await page.close();
  });
});
