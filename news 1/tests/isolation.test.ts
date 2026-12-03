import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { useTempData, req, makeUser } from "./helpers";
const dir = useTempData();

const store = await import("@/lib/store");
const articlesRoute = await import("@/app/api/articles/route");
const articleRoute = await import("@/app/api/articles/[id]/route");
const verifyRoute = await import("@/app/api/articles/[id]/verify/route");
const exportRoute = await import("@/app/api/articles/[id]/export/route");
const photoRoute = await import("@/app/api/articles/[id]/photos/[photoId]/route");
const settingsRoute = await import("@/app/api/settings/route");
const settingsTest = await import("@/app/api/settings/test/route");
const inboxRoute = await import("@/app/api/inbox/route");
const agenciesRoute = await import("@/app/api/agencies/route");
const agencyRoute = await import("@/app/api/agencies/[id]/route");

const p = (id: string) => ({ params: Promise.resolve({ id }) });

describe("회원 간 자료 분리", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>;
  let u1: Awaited<ReturnType<typeof makeUser>>;
  let u2: Awaited<ReturnType<typeof makeUser>>;

  beforeEach(async () => {
    store.resetForTests();
    admin = await makeUser("admin@x.kr");
    u1 = await makeUser("u1@x.kr");
    u2 = await makeUser("u2@x.kr");
    const photoDir = path.join(dir, "photos", u1.user.id, "a1");
    fs.mkdirSync(photoDir, { recursive: true });
    fs.writeFileSync(path.join(photoDir, "p1.jpg"), "jpg");
    store.saveArticle(u1.user.id, {
      id: "a1", userId: u1.user.id, kind: "press", agencyId: null, title: "u1 기사", createdAt: "2026-12-03", length: "normal",
      sources: [{ id: 1, label: "자료", origin: "paste", date: null, text: "본문 100명", truncated: false }],
      photos: [{ id: "p1", fileName: "p1.jpg", mime: "image/jpeg", path: path.join("photos", u1.user.id, "a1", "p1.jpg") }],
      draft: { headline: "제목", subhead: "", lead: { text: "본문 100명", sourceIds: [1] }, body: [], checkItems: [] },
    });
  });

  it("주인은 자기 기사를 본다", async () => {
    expect((await articleRoute.GET(req("/x", { cookie: u1.cookie }), p("a1"))).status).toBe(200);
    const list = await (await articlesRoute.GET(req("/api/articles", { cookie: u1.cookie }))).json();
    expect(list).toHaveLength(1);
  });

  it("다른 회원은 목록에서 못 보고, 모든 경로가 404", async () => {
    const c = u2.cookie;
    expect(await (await articlesRoute.GET(req("/api/articles", { cookie: c }))).json()).toEqual([]);
    expect((await articleRoute.GET(req("/x", { cookie: c }), p("a1"))).status).toBe(404);
    expect((await articleRoute.PUT(req("/x", { method: "PUT", cookie: c, json: { title: "가로채기" } }), p("a1"))).status).toBe(404);
    expect((await articleRoute.DELETE(req("/x", { method: "DELETE", cookie: c }), p("a1"))).status).toBe(404);
    expect((await verifyRoute.POST(req("/x", { method: "POST", cookie: c, json: {} }), p("a1"))).status).toBe(404);
    expect((await exportRoute.GET(req("/x?format=txt", { cookie: c }), p("a1"))).status).toBe(404);
    expect((await photoRoute.GET(req("/x", { cookie: c }), { params: Promise.resolve({ id: "a1", photoId: "p1" }) })).status).toBe(404);
    expect(store.getArticle(u1.user.id, "a1")?.title).toBe("u1 기사");
    expect(fs.existsSync(path.join(dir, "photos", u1.user.id, "a1", "p1.jpg"))).toBe(true);
  });

  it("운영자도 회원 기사를 볼 수 없다", async () => {
    expect((await articleRoute.GET(req("/x", { cookie: admin.cookie }), p("a1"))).status).toBe(404);
  });

  it("로그인하지 않으면 401", async () => {
    expect((await articlesRoute.GET(req("/api/articles"))).status).toBe(401);
    expect((await articleRoute.GET(req("/x"), p("a1"))).status).toBe(401);
  });

  it("설정·메일함·출입처 수정은 운영자 전용", async () => {
    const c = u1.cookie;
    expect((await settingsRoute.GET(req("/x", { cookie: c }))).status).toBe(403);
    expect((await settingsRoute.PUT(req("/x", { method: "PUT", cookie: c, json: {} }))).status).toBe(403);
    expect((await settingsTest.POST(req("/x", { method: "POST", cookie: c, json: { target: "mail" } }))).status).toBe(403);
    expect((await inboxRoute.GET(req("/api/inbox", { cookie: c }))).status).toBe(403);
    expect((await agenciesRoute.POST(req("/x", { method: "POST", cookie: c, json: { name: "x", category: "기타" } }))).status).toBe(403);
    expect((await agencyRoute.DELETE(req("/x", { method: "DELETE", cookie: c }), p("default-1"))).status).toBe(403);
    expect((await agenciesRoute.GET(req("/x", { cookie: c }))).status).toBe(200);
    expect((await settingsRoute.GET(req("/x", { cookie: admin.cookie }))).status).toBe(200);
  });
});
