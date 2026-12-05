import { describe, it, expect, beforeEach, vi } from "vitest";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const claudeJson = vi.fn();
vi.mock("@/lib/claude", async (orig) => ({ ...(await orig<typeof import("@/lib/claude")>()), claudeJson: (...a: unknown[]) => claudeJson(...a) }));

const store = await import("@/lib/store");
const { naverSearch, stripTags } = await import("@/lib/critique/search");
const { findIssues } = await import("@/lib/critique/issues");
const { savePressItem } = await import("@/lib/press/pressStore");
const searchRoute = await import("@/app/api/critique/search/route");
const draftRoute = await import("@/app/api/critique/draft/route");

function naverFetch(items: Record<string, unknown[]>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const f = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    const kind = url.match(/search\/(\w+)\.json/)![1];
    return new Response(JSON.stringify({ items: items[kind] ?? [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { f: f as unknown as typeof fetch, calls };
}

describe("네이버 검색", () => {
  beforeEach(() => {
    process.env.NAVER_CLIENT_ID = "id1";
    process.env.NAVER_CLIENT_SECRET = "sec1";
  });

  it("태그와 HTML 엔티티를 지운다", () => {
    expect(stripTags("<b>목포</b>&amp;신안 &quot;버스&quot; &lt;고장&gt;")).toBe('목포&신안 "버스" <고장>');
  });

  it("키를 헤더로 보내고 결과를 정리한다", async () => {
    const { f, calls } = naverFetch({ news: [{ title: "<b>목포</b> 정류장 고장", originallink: "https://n.example/1", link: "https://n.naver/1", description: "온열의자 &amp; 고장", pubDate: "Tue, 02 Dec 2026 09:00:00 +0900" }] });
    const r = await naverSearch("news", "목포 정류장", 10, f);
    expect(r[0]).toMatchObject({ title: "목포 정류장 고장", link: "https://n.example/1", description: "온열의자 & 고장", date: "2026-12-02", kind: "news" });
    expect(calls[0].headers["x-naver-client-id"]).toBe("id1");
    expect(calls[0].url).toContain("query=" + encodeURIComponent("목포 정류장"));
  });

  it("키가 없으면 안내와 함께 400", async () => {
    delete process.env.NAVER_CLIENT_ID;
    const err = await naverSearch("news", "x", 10, naverFetch({}).f).catch((e) => e);
    expect(err.status).toBe(400);
    expect(err.message).toContain("네이버 검색 키");
  });
});

describe("사안 후보", () => {
  beforeEach(() => claudeJson.mockReset());
  it("근거가 2건 미만인 사안은 버리고 최대 5개", async () => {
    claudeJson.mockResolvedValue({ issues: [
      { title: "A", summary: "a", sourceIds: [1, 2] }, { title: "B", summary: "b", sourceIds: [3] },
      ...Array.from({ length: 6 }, (_, i) => ({ title: `C${i}`, summary: "c", sourceIds: [1, 3] })),
    ] });
    const sources = [1, 2, 3].map((id) => ({ id, label: `[뉴스] ${id}`, origin: "web" as const, date: "2026-12-0" + id, text: "t", truncated: false }));
    const issues = await findIssues(sources);
    expect(issues.map((i) => i.title)).not.toContain("B");
    expect(issues).toHaveLength(5);
    expect(issues[0]).toMatchObject({ title: "A", latest: "2026-12-02" });
    expect(claudeJson.mock.calls[0][0].tier).toBe("pro");
  });
});

describe("지적기사 API", () => {
  let free: Awaited<ReturnType<typeof makeUser>>;
  let paid: Awaited<ReturnType<typeof makeUser>>;
  let other: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    process.env.NAVER_CLIENT_ID = "id1";
    process.env.NAVER_CLIENT_SECRET = "sec1";
    claudeJson.mockReset().mockImplementation((o: { system: string; user: string }) => {
      if (o.system.includes("지적할 만한 사안")) return Promise.resolve({ issues: [{ title: "정류장 온열의자 고장", summary: "잇단 고장", sourceIds: [1, 2] }] });
      if (o.system.includes("팩트체크")) return Promise.resolve({ results: [{ index: 0, status: "ok", note: "" }] });
      return Promise.resolve({ headline: "온열의자 고장", subhead: "", lead: { text: "고장이 잇따랐다.", sourceIds: [1] }, body: [], checkItems: [], agencyQuestions: ["고장 대수는?"], followUps: ["현장 확인"] });
    });
    vi.stubGlobal("fetch", naverFetch({ news: [{ title: "정류장 의자 고장", originallink: "https://n/1", link: "https://n/1", description: "고장 잇따라", pubDate: "Tue, 02 Dec 2026 09:00:00 +0900" }], blog: [], cafearticle: [] }).f);
    await makeUser("admin@x.kr");
    free = await makeUser("f@x.kr");
    paid = await makeUser("p@x.kr", { plan: "paid" });
    other = await makeUser("o@x.kr", { plan: "paid" });
    savePressItem({ origin: "web", userId: null, agencyCode: "mokpo", region: "목포", title: "목포시, 온열의자 전수 점검", url: null, from: "목포시청", postedAt: new Date().toISOString(),
      bodyText: "목포시는 온열의자를 전수 점검한다고 밝혔다.", files: [], dedupeKey: "w1" });
  });

  it("무료 사용자는 검색부터 402", async () => {
    const res = await searchRoute.POST(req("/x", { method: "POST", cookie: free.cookie, json: { agency: "목포시", keywords: "온열의자" } }));
    expect(res.status).toBe(402);
  });

  it("검색 → 사안 → 초안, 기관 해명 자료(공용 보도자료)도 자료에 들어간다", async () => {
    const s = await (await searchRoute.POST(req("/x", { method: "POST", cookie: paid.cookie, json: { agency: "목포시", keywords: "온열의자", days: 30, tips: "시민 제보: 3곳 고장" } }))).json();
    expect(s.issues[0].title).toBe("정류장 온열의자 고장");
    const labels = s.sources.map((x: { label: string }) => x.label);
    expect(labels.some((l: string) => l.startsWith("[뉴스]"))).toBe(true);
    expect(labels.some((l: string) => l.includes("목포시, 온열의자 전수 점검"))).toBe(true);
    expect(labels.some((l: string) => l.includes("제보"))).toBe(true);
    const res = await draftRoute.POST(req("/x", { method: "POST", cookie: paid.cookie, json: { sessionId: s.sessionId, issueIndex: 0, length: "normal" } }));
    expect(res.status).toBe(200);
    const a = await res.json();
    expect(a.kind).toBe("critique");
    expect(a.draft.agencyQuestions).toEqual(["고장 대수는?"]);
    expect(a.draft.followUps).toEqual(["현장 확인"]);
    expect(store.getArticle(paid.user.id, a.id)).not.toBeNull();
  });

  it("남의 검색 세션은 404", async () => {
    const s = await (await searchRoute.POST(req("/x", { method: "POST", cookie: paid.cookie, json: { agency: "목포시", keywords: "온열의자" } }))).json();
    const res = await draftRoute.POST(req("/x", { method: "POST", cookie: other.cookie, json: { sessionId: s.sessionId, issueIndex: 0, length: "normal" } }));
    expect(res.status).toBe(404);
  });

  it("기관 이름이 없으면 400", async () => {
    expect((await searchRoute.POST(req("/x", { method: "POST", cookie: paid.cookie, json: { agency: " ", keywords: "" } }))).status).toBe(400);
  });
});
