import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { useTempData, req, makeUser } from "./helpers";
const dir = useTempData();

const store = await import("@/lib/store");
const { getDb } = await import("@/lib/db");
const { savePressItem } = await import("@/lib/press/pressStore");
const { saveStyle } = await import("@/lib/style");
const users = await import("@/lib/users");
const accountRoute = await import("@/app/api/account/route");
const adminUserRoute = await import("@/app/api/admin/users/[id]/route");
const meRoute = await import("@/app/api/auth/me/route");

async function seedData(userId: string) {
  fs.mkdirSync(path.join(dir, "photos", userId, "a1"), { recursive: true });
  fs.writeFileSync(path.join(dir, "photos", userId, "a1", "p1.jpg"), "x");
  store.saveArticle(userId, { id: `a-${userId}`, userId, kind: "press", agencyId: null, title: "t", createdAt: "2026-12-03", length: "normal", sources: [], photos: [], draft: null });
  const pid = savePressItem({ origin: "mail", userId, agencyCode: null, region: null, title: "메일", url: null, from: null, postedAt: null, bodyText: "b",
    files: [{ name: "a.hwp", data: Buffer.from("h") }], dedupeKey: `m-${userId}` })!;
  getDb().prepare("INSERT INTO other_mail (id, user_id, subject, from_addr, received_at, body_text, dedupe_key) VALUES (?, ?, 's', 'f', ?, 'b', ?)").run(`o-${userId}`, userId, new Date().toISOString(), `o-${userId}`);
  saveStyle(userId, { samples: ["내 기사"], summary: null });
  return pid;
}

describe("회원 탈퇴 (검토 반영)", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>;
  let u: Awaited<ReturnType<typeof makeUser>>;
  let keep: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    admin = await makeUser("admin@x.kr");
    u = await makeUser("u@x.kr");
    keep = await makeUser("k@x.kr");
  });

  it("비밀번호가 틀리면 400, 아무것도 지우지 않는다", async () => {
    await seedData(u.user.id);
    const res = await accountRoute.DELETE(req("/x", { method: "DELETE", cookie: u.cookie, json: { password: "wrong-pass" } }));
    expect(res.status).toBe(400);
    expect(users.getUser(u.user.id)).not.toBeNull();
  });

  it("탈퇴하면 그 사람의 기사·사진·메일·문체·세션을 모두 지우고, 다른 회원 자료는 남는다", async () => {
    const pid = await seedData(u.user.id);
    const keepPid = await seedData(keep.user.id);
    const res = await accountRoute.DELETE(req("/x", { method: "DELETE", cookie: u.cookie, json: { password: "password123" } }));
    expect(res.status).toBe(200);
    expect(users.getUser(u.user.id)).toBeNull();
    for (const [table, col] of [["articles", "user_id"], ["press_items", "user_id"], ["other_mail", "user_id"], ["style_profiles", "user_id"], ["sessions", "user_id"]]) {
      expect((getDb().prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`).get(u.user.id) as { n: number }).n, table).toBe(0);
    }
    expect(fs.existsSync(path.join(dir, "photos", u.user.id))).toBe(false);
    expect(fs.existsSync(path.join(dir, "press", pid))).toBe(false);
    expect((await meRoute.GET(req("/x", { cookie: u.cookie }))).status).toBe(401);
    expect(store.getArticle(keep.user.id, `a-${keep.user.id}`)).not.toBeNull();
    expect(fs.existsSync(path.join(dir, "press", keepPid))).toBe(true);
  });

  it("운영자는 회원을 삭제할 수 있지만 자기 자신은 안 된다", async () => {
    await seedData(u.user.id);
    expect((await adminUserRoute.DELETE(req("/x", { method: "DELETE", cookie: admin.cookie }), { params: Promise.resolve({ id: u.user.id }) })).status).toBe(200);
    expect(users.getUser(u.user.id)).toBeNull();
    expect((await adminUserRoute.DELETE(req("/x", { method: "DELETE", cookie: admin.cookie }), { params: Promise.resolve({ id: admin.user.id }) })).status).toBe(400);
    expect((await adminUserRoute.DELETE(req("/x", { method: "DELETE", cookie: keep.cookie }), { params: Promise.resolve({ id: admin.user.id }) })).status).toBe(403);
  });

  it("운영자 계정은 스스로 탈퇴할 수 없다", async () => {
    expect((await accountRoute.DELETE(req("/x", { method: "DELETE", cookie: admin.cookie, json: { password: "password123" } }))).status).toBe(400);
  });
});
