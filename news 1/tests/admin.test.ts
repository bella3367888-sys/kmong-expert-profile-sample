import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { useTempData, req, makeUser } from "./helpers";
const dir = useTempData();

const store = await import("@/lib/store");
const usersRoute = await import("@/app/api/admin/users/route");
const userRoute = await import("@/app/api/admin/users/[id]/route");
const configRoute = await import("@/app/api/admin/config/route");
const users = await import("@/lib/users");
const { importPc } = await import("@/lib/importPc");
const { getDb } = await import("@/lib/db");

const p = (id: string) => ({ params: Promise.resolve({ id }) });

describe("운영자 화면 API", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>;
  let member: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    admin = await makeUser("admin@x.kr");
    member = await makeUser("m@x.kr");
    store.saveArticle(member.user.id, {
      id: "secret1", userId: member.user.id, kind: "press", agencyId: null, title: "비공개 단독 취재 제목", createdAt: "2026-12-03",
      length: "normal", sources: [{ id: 1, label: "자료", origin: "paste", date: null, text: "비공개 본문", truncated: false }], photos: [], draft: null,
    });
  });

  it("일반 회원은 403", async () => {
    expect((await usersRoute.GET(req("/x", { cookie: member.cookie }))).status).toBe(403);
    expect((await configRoute.GET(req("/x", { cookie: member.cookie }))).status).toBe(403);
    expect((await userRoute.PUT(req("/x", { method: "PUT", cookie: member.cookie, json: { plan: "paid" } }), p(member.user.id))).status).toBe(403);
  });

  it("회원 목록에 기사 제목·본문·비밀번호 해시가 없다", async () => {
    const res = await usersRoute.GET(req("/x", { cookie: admin.cookie }));
    const text = await res.text();
    expect(text).toContain("m@x.kr");
    expect(text).not.toContain("비공개 단독 취재 제목");
    expect(text).not.toContain("비공개 본문");
    expect(text).not.toContain("pw_hash");
    const body = JSON.parse(text);
    expect(body.users[0]).toHaveProperty("monthCostUsd");
    expect(body).toHaveProperty("monthTotalUsd");
  });

  it("승인하면 pending → active, 요금제도 바꾼다", async () => {
    const pending = await makeUser("p@x.kr", { status: "pending" });
    const res = await userRoute.PUT(req("/x", { method: "PUT", cookie: admin.cookie, json: { status: "active", plan: "paid" } }), p(pending.user.id));
    expect(res.status).toBe(200);
    expect(users.getUser(pending.user.id)).toMatchObject({ status: "active", plan: "paid" });
  });

  it("잘못된 값은 400, 운영자 자신은 정지할 수 없다", async () => {
    expect((await userRoute.PUT(req("/x", { method: "PUT", cookie: admin.cookie, json: { plan: "vip" } }), p(member.user.id))).status).toBe(400);
    expect((await userRoute.PUT(req("/x", { method: "PUT", cookie: admin.cookie, json: { status: "suspended" } }), p(admin.user.id))).status).toBe(400);
    expect((await userRoute.PUT(req("/x", { method: "PUT", cookie: admin.cookie, json: { status: "active" } }), p("nope"))).status).toBe(404);
  });

  it("요금제 값을 읽고 바꾼다", async () => {
    const res = await configRoute.PUT(req("/x", { method: "PUT", cookie: admin.cookie, json: { free_daily_press: 3, price_text: "월 2만원" } }));
    expect(await res.json()).toMatchObject({ free_daily_press: 3, price_text: "월 2만원" });
  });
});

describe("PC판 자료 옮기기", () => {
  it("기사·사진·문체 예시를 운영자 계정으로 옮기고, 원래 파일은 바꾸지 않는다", async () => {
    store.resetForTests();
    const admin = await makeUser("admin@x.kr");
    const old = fs.mkdtempSync(path.join(os.tmpdir(), "pc-"));
    const db = new Database(path.join(old, "app.db"));
    db.exec(`CREATE TABLE articles (id TEXT PRIMARY KEY, kind TEXT, title TEXT, created_at TEXT, json TEXT);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);`);
    const mk = (id: string, photo: boolean) => JSON.stringify({ id, kind: "press", agencyId: null, title: `옛 기사 ${id}`, createdAt: "2026-12-01", length: "normal", sources: [],
      photos: photo ? [{ id: "p1", fileName: "a.jpg", mime: "image/jpeg", path: `photos/${id}/p1.jpg` }] : [], draft: null });
    db.prepare("INSERT INTO articles VALUES (?, 'press', ?, '2026-12-01', ?)").run("o1", "옛 기사 o1", mk("o1", true));
    db.prepare("INSERT INTO articles VALUES (?, 'press', ?, '2026-12-01', ?)").run("o2", "옛 기사 o2", mk("o2", false));
    db.close();
    fs.mkdirSync(path.join(old, "photos", "o1"), { recursive: true });
    fs.writeFileSync(path.join(old, "photos", "o1", "p1.jpg"), "JPG");
    fs.writeFileSync(path.join(old, "settings.json"), JSON.stringify({ styleExamples: ["예전 기사 예시 1", "예전 기사 예시 2"] }));
    const before = fs.readFileSync(path.join(old, "app.db"));

    const r = importPc(old, admin.user.id);
    expect(r).toEqual({ articles: 2, styleSamples: 2 });
    const a = store.getArticle(admin.user.id, "o1")!;
    expect(a.userId).toBe(admin.user.id);
    expect(fs.readFileSync(path.join(dir, a.photos[0].path)).toString()).toBe("JPG");
    expect(a.photos[0].path).toContain(admin.user.id);
    const row = getDb().prepare("SELECT samples_json FROM style_profiles WHERE user_id = ?").get(admin.user.id) as { samples_json: string };
    expect(JSON.parse(row.samples_json)).toEqual(["예전 기사 예시 1", "예전 기사 예시 2"]);
    expect(fs.readFileSync(path.join(old, "app.db")).equals(before)).toBe(true);
    expect(importPc(old, admin.user.id).articles).toBe(0);
  });
});

describe("수집 상태 API", async () => {
  const crawlRoute = await import("@/app/api/admin/crawl/route");
  it("운영자만, 켜기·끄기", async () => {
    store.resetForTests();
    const admin = await makeUser("admin@x.kr");
    const member = await makeUser("m@x.kr");
    expect((await crawlRoute.GET(req("/x", { cookie: member.cookie }))).status).toBe(403);
    const list = await (await crawlRoute.GET(req("/x", { cookie: admin.cookie }))).json();
    expect(list.find((s: { code: string }) => s.code === "muan")).toMatchObject({ enabled: true, verified: true });
    await crawlRoute.POST(req("/x", { method: "POST", cookie: admin.cookie, json: { code: "muan", enabled: false } }));
    const after = await (await crawlRoute.GET(req("/x", { cookie: admin.cookie }))).json();
    expect(after.find((s: { code: string }) => s.code === "muan").enabled).toBe(false);
    expect((await crawlRoute.POST(req("/x", { method: "POST", cookie: admin.cookie, json: { code: "nope", enabled: true } }))).status).toBe(400);
  });
});

describe("지금 모으기 (기다렸다가 결과)", async () => {
  const crawlRoute = await import("@/app/api/admin/crawl/route");
  it("wait이면 수집이 끝난 뒤 기관별 결과를 돌려준다", async () => {
    store.resetForTests();
    const admin = await makeUser("admin@x.kr");
    const { setCrawlEnabled } = await import("@/lib/crawl/runner");
    const { AGENCY_SOURCES } = await import("@/lib/crawl/agencies");
    for (const a of AGENCY_SOURCES) setCrawlEnabled(a.code, false);
    const res = await crawlRoute.POST(req("/x", { method: "POST", cookie: admin.cookie, json: { run: true, wait: true } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ done: true, results: {} });
  });
});
