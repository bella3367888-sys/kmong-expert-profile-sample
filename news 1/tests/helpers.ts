import os from "node:os";
import path from "node:path";
import fs from "node:fs";

/** 테스트마다 별도 데이터 폴더를 쓴다. 가장 먼저 import해야 한다. */
export function useTempData(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-"));
  process.env.NW_DB_PATH = path.join(dir, "t.db");
  process.env.NW_SETTINGS_PATH = path.join(dir, "s.json");
  process.env.NW_DATA_DIR = dir;
  return dir;
}

export function req(url: string, init: RequestInit & { cookie?: string; json?: unknown } = {}): Request {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.json);
  }
  return new Request(new URL(url, "http://localhost").toString(), { ...init, headers, body });
}

export function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  return set.split(";")[0];
}

/** 활성 사용자를 만들고 세션 쿠키를 돌려준다. 첫 호출은 운영자(admin)가 된다. */
export async function makeUser(email: string, opts: { plan?: "free" | "paid"; status?: "active" | "pending" | "suspended" } = {}) {
  const users = await import("@/lib/users");
  const auth = await import("@/lib/auth");
  const u = await users.createUser({ email, password: "password123", name: email.split("@")[0], outlet: "테스트일보", regions: ["목포"], phone: "" });
  const updated = users.updateUser(u.id, { status: opts.status ?? "active", ...(opts.plan ? { plan: opts.plan } : {}) })!;
  return { user: updated, cookie: `nw_session=${auth.createSession(u.id)}` };
}

/** 비밀번호 해시 없이 사용자 행만 빠르게 넣는다 (id 지정). */
export async function seedUser(id: string, plan: "free" | "paid" = "paid", role: "admin" | "member" = "member") {
  const { getDb } = await import("@/lib/db");
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO users (id, email, pw_hash, name, outlet, regions_json, phone, role, status, plan, inbox_token, created_at)
       VALUES (?, ?, 'x', ?, '테스트일보', '["목포"]', '', ?, 'active', ?, ?, ?)`,
    )
    .run(id, `${id}@x.kr`, id, role, plan, `tok${id}`.padEnd(10, "0").slice(0, 10), new Date().toISOString());
}
