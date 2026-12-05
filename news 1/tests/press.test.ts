import { describe, it, expect, beforeEach, vi } from "vitest";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const writePressDraft = vi.fn();
const verifyDraft = vi.fn();
vi.mock("@/lib/pressDraft", () => ({ writePressDraft: (...a: unknown[]) => writePressDraft(...a) }));
vi.mock("@/lib/verify", () => ({ verifyDraft: (...a: unknown[]) => verifyDraft(...a) }));

const store = await import("@/lib/store");
const { savePressItem } = await import("@/lib/press/pressStore");
const pressRoute = await import("@/app/api/press/route");
const pressItemRoute = await import("@/app/api/press/[id]/route");
const fileRoute = await import("@/app/api/press/[id]/files/[n]/route");
const articlesRoute = await import("@/app/api/articles/route");

const p = (id: string) => ({ params: Promise.resolve({ id }) });
const base = { url: null, from: null, postedAt: new Date().toISOString(), files: [] as { name: string; data: Buffer }[] };

describe("보도자료 목록 API", () => {
  let u1: Awaited<ReturnType<typeof makeUser>>;
  let u2: Awaited<ReturnType<typeof makeUser>>;
  let webMokpo: string, webShinan: string, mailU1: string;

  beforeEach(async () => {
    store.resetForTests();
    writePressDraft.mockReset().mockResolvedValue({ headline: "제목", subhead: "", lead: { text: "리드", sourceIds: [1] }, body: [], checkItems: [] });
    verifyDraft.mockReset().mockImplementation(async (d: unknown) => d);
    await makeUser("admin@x.kr");
    u1 = await makeUser("u1@x.kr");
    u2 = await makeUser("u2@x.kr");
    webMokpo = savePressItem({ ...base, origin: "web", userId: null, agencyCode: "mokpo", region: "목포", title: "목포시 해양관광", bodyText: "목포시는 해양관광을 키운다.", dedupeKey: "w1" })!;
    webShinan = savePressItem({ ...base, origin: "web", userId: null, agencyCode: "shinan", region: "신안", title: "신안군 이동장터", bodyText: "신안군 이동장터 운영.", dedupeKey: "w2" })!;
    mailU1 = savePressItem({ ...base, origin: "mail", userId: u1.user.id, agencyCode: null, region: null, title: "[보도자료] 수협 위판", bodyText: "수협 위판액 1,234억원.",
      files: [{ name: "위판.hwp", data: Buffer.from("HWP") }], dedupeKey: "m1" })!;
  });

  it("공용과 내 메일을 함께, 남의 메일은 빼고", async () => {
    const r1 = await (await pressRoute.GET(req("/api/press?days=3", { cookie: u1.cookie }))).json();
    expect(r1.items.map((i: { id: string }) => i.id).sort()).toEqual([webMokpo, webShinan, mailU1].sort());
    const r2 = await (await pressRoute.GET(req("/api/press?days=3", { cookie: u2.cookie }))).json();
    expect(r2.items.map((i: { id: string }) => i.id).sort()).toEqual([webMokpo, webShinan].sort());
  });

  it("지역 필터는 공용 항목에만", async () => {
    const r = await (await pressRoute.GET(req("/api/press?days=3&regions=신안", { cookie: u1.cookie }))).json();
    expect(r.items.map((i: { id: string }) => i.id).sort()).toEqual([webShinan, mailU1].sort());
  });

  it("남의 메일 항목과 첨부는 404", async () => {
    expect((await pressItemRoute.GET(req("/x", { cookie: u2.cookie }), p(mailU1))).status).toBe(404);
    expect((await fileRoute.GET(req("/x", { cookie: u2.cookie }), { params: Promise.resolve({ id: mailU1, n: "0" }) })).status).toBe(404);
    const ok = await fileRoute.GET(req("/x", { cookie: u1.cookie }), { params: Promise.resolve({ id: mailU1, n: "0" }) });
    expect(ok.status).toBe(200);
    expect(Buffer.from(await ok.arrayBuffer()).toString()).toBe("HWP");
  });

  it("보도자료로 기사를 만들면 작성됨 표시는 그 사용자에게만", async () => {
    const res = await articlesRoute.POST(req("/api/articles", { method: "POST", cookie: u1.cookie, json: { from: "press", pressId: webMokpo, length: "short" } }));
    expect(res.status).toBe(200);
    const a = await res.json();
    expect(a.pressId).toBe(webMokpo);
    expect(a.sources[0]).toMatchObject({ origin: "web", text: "목포시는 해양관광을 키운다." });
    const r1 = await (await pressRoute.GET(req("/api/press?days=3", { cookie: u1.cookie }))).json();
    expect(r1.items.find((i: { id: string }) => i.id === webMokpo).doneArticleId).toBe(a.id);
    const r2 = await (await pressRoute.GET(req("/api/press?days=3", { cookie: u2.cookie }))).json();
    expect(r2.items.find((i: { id: string }) => i.id === webMokpo).doneArticleId).toBeNull();
  });

  it("남의 메일 항목으로는 기사를 만들 수 없다", async () => {
    const res = await articlesRoute.POST(req("/api/articles", { method: "POST", cookie: u2.cookie, json: { from: "press", pressId: mailU1, length: "short" } }));
    expect(res.status).toBe(404);
    expect(writePressDraft).not.toHaveBeenCalled();
  });
});
