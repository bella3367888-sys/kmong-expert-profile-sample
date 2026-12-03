import { describe, it, expect, beforeEach, vi } from "vitest";
import JSZip from "jszip";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const claudeJson = vi.fn();
vi.mock("@/lib/claude", async (orig) => ({ ...(await orig<typeof import("@/lib/claude")>()), claudeJson: (...a: unknown[]) => claudeJson(...a) }));

const store = await import("@/lib/store");
const { checkAdExpressions } = await import("@/lib/adCheck");
const { formatArticleText } = await import("@/lib/formatText");
const { draftToDocx } = await import("@/lib/exportDocx");
const adRoute = await import("@/app/api/ad/route");
import type { Article } from "@/lib/types";

const adReply = { headline: "바다향 횟집 개업", subhead: "", lead: { text: "바다향이 1일 문을 열었다.", sourceIds: [1] }, body: [{ text: "모든 메뉴를 10% 할인한다.", sourceIds: [1] }], checkItems: [] };

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}

describe("홍보기사 표현 점검", () => {
  it("최상급·단정 표현", () => {
    const r = checkAdExpressions("국내 최고 수준의 맛, 고객 만족 100% 보장", false);
    expect(r).toEqual(expect.arrayContaining([expect.stringContaining("'최고'"), expect.stringContaining("'100%'"), expect.stringContaining("'보장'")]));
  });
  it("병원 광고는 치료 효과·체험담도 짚는다", () => {
    expect(checkAdExpressions("치료 효과를 보장하는 시술", true).some((x) => x.includes("'치료 효과'"))).toBe(true);
    expect(checkAdExpressions("치료 효과를 보장하는 시술", false).some((x) => x.includes("'치료 효과'"))).toBe(false);
    expect(checkAdExpressions("평범한 개업 소식", true)).toEqual([]);
  });
});

describe("표시 문구", () => {
  const a: Article = { id: "x", userId: "u", kind: "ad", label: "[광고]", agencyId: null, title: "t", createdAt: "2026-12-03", length: "normal", sources: [], photos: [],
    draft: { headline: "바다향 횟집 개업", subhead: "", lead: { text: "리드.", sourceIds: [] }, body: [], checkItems: [] } };
  it("복사 텍스트 첫 줄은 [광고] 제목", () => {
    expect(formatArticleText(a, { withMarks: false, byline: "" }).split("\n")[0]).toBe("[광고] 바다향 횟집 개업");
  });
  it("워드 파일 제목에도 붙는다", async () => {
    const buf = await draftToDocx(a, "홍길동");
    const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
    expect(xml).toContain("[광고] 바다향 횟집 개업");
    expect(xml).toContain("홍길동 기자");
  });
});

describe("홍보기사 API", () => {
  let free: Awaited<ReturnType<typeof makeUser>>;
  let paid: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    claudeJson.mockReset().mockImplementation((o: { system: string }) =>
      Promise.resolve(o.system.includes("팩트체크") ? { results: [{ index: 0, status: "ok", note: "" }, { index: 1, status: "ok", note: "" }] } : adReply));
    await makeUser("admin@x.kr");
    free = await makeUser("f@x.kr");
    paid = await makeUser("p@x.kr", { plan: "paid" });
  });

  it("무료 사용자는 402, AI를 부르지 않는다", async () => {
    const res = await adRoute.POST(req("/api/ad", { method: "POST", cookie: free.cookie, body: form({ pasted: "원고", label: "[광고]" }) }));
    expect(res.status).toBe(402);
    expect(claudeJson).not.toHaveBeenCalled();
  });

  it("표시 문구가 비었거나 목록 밖이면 400", async () => {
    expect((await adRoute.POST(req("/api/ad", { method: "POST", cookie: paid.cookie, body: form({ pasted: "원고", label: "" }) }))).status).toBe(400);
    expect((await adRoute.POST(req("/api/ad", { method: "POST", cookie: paid.cookie, body: form({ pasted: "원고", label: "[홍보아님]" }) }))).status).toBe(400);
  });

  it("홍보기사를 만들면 kind ad·표시 문구·표현 점검이 저장된다", async () => {
    const res = await adRoute.POST(req("/api/ad", { method: "POST", cookie: paid.cookie, body: form({ pasted: "바다향 횟집 개업. 최고의 신선도! 12월 모든 메뉴 10% 할인", label: "[기획]", memo: "할인 강조", medical: "0" }) }));
    expect(res.status).toBe(200);
    const a = await res.json();
    expect(a).toMatchObject({ kind: "ad", label: "[기획]" });
    expect(a.draft.checkItems.some((c: string) => c.includes("'최고'"))).toBe(true);
    const draftCall = claudeJson.mock.calls.find((c) => !c[0].system.includes("팩트체크"))![0];
    expect(draftCall.tier).toBe("pro");
    expect(draftCall.user).toContain("할인 강조");
    expect(store.listArticles(paid.user.id)[0].kind).toBe("ad");
  });
});
