import { describe, it, expect, beforeEach } from "vitest";
import { useTempData, req, cookieFrom } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const auth = await import("@/lib/auth");
const users = await import("@/lib/users");
const signup = await import("@/app/api/auth/signup/route");
const login = await import("@/app/api/auth/login/route");
const me = await import("@/app/api/auth/me/route");
const logout = await import("@/app/api/auth/logout/route");

const base = { name: "홍길동", outlet: "전남매일", regions: ["목포"], phone: "010-0000-0000" };
const signupReq = (email: string, password = "password123") =>
  req("/api/auth/signup", { method: "POST", json: { email, password, ...base } });

describe("auth", () => {
  beforeEach(() => store.resetForTests());

  it("비밀번호 해시는 원문을 담지 않고 검증된다", async () => {
    const h = await auth.hashPassword("secret-pass");
    expect(h).not.toContain("secret-pass");
    expect(await auth.verifyPassword("secret-pass", h)).toBe(true);
    expect(await auth.verifyPassword("wrong", h)).toBe(false);
  });

  it("첫 가입자는 운영자·활성, 둘째는 승인 대기", async () => {
    const r1 = await signup.POST(signupReq("a@x.kr"));
    expect(r1.status).toBe(200);
    const r2 = await signup.POST(signupReq("b@x.kr"));
    const u1 = users.findUserByEmail("a@x.kr")!;
    const u2 = users.findUserByEmail("b@x.kr")!;
    expect([u1.role, u1.status]).toEqual(["admin", "active"]);
    expect([u2.role, u2.status, u2.plan]).toEqual(["member", "pending", "free"]);
    expect(u1.inboxToken).toMatch(/^[a-z0-9]{10}$/);
    expect(JSON.stringify(await r2.json())).not.toContain("pw_hash");
  });

  it("같은 이메일·짧은 비밀번호·빈 이름은 400", async () => {
    await signup.POST(signupReq("a@x.kr"));
    expect((await signup.POST(signupReq("A@x.kr"))).status).toBe(400);
    expect((await signup.POST(signupReq("c@x.kr", "short"))).status).toBe(400);
    const bad = await signup.POST(req("/api/auth/signup", { method: "POST", json: { email: "d@x.kr", password: "password123", ...base, name: " " } }));
    expect(bad.status).toBe(400);
  });

  it("로그인하면 HttpOnly 세션 쿠키가 생기고 me가 사용자를 돌려준다", async () => {
    await signup.POST(signupReq("a@x.kr"));
    const res = await login.POST(req("/api/auth/login", { method: "POST", json: { email: "a@x.kr", password: "password123" } }));
    expect(res.status).toBe(200);
    const set = res.headers.get("set-cookie")!;
    expect(set).toContain("nw_session=");
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");
    const body = await (await me.GET(req("/api/auth/me", { cookie: cookieFrom(res) }))).json();
    expect(body.user.email).toBe("a@x.kr");
    expect(JSON.stringify(body)).not.toContain("pw_hash");
  });

  it("APP_URL이 https면 쿠키에 Secure가 붙는다", async () => {
    process.env.APP_URL = "https://news.example.kr";
    try {
      const res = await signup.POST(signupReq("a@x.kr"));
      expect(res.headers.get("set-cookie")).toContain("Secure");
    } finally {
      delete process.env.APP_URL;
    }
  });

  it("틀린 비밀번호 5번 뒤에는 맞는 비밀번호도 429", async () => {
    await signup.POST(signupReq("a@x.kr"));
    for (let i = 0; i < 5; i++) {
      const r = await login.POST(req("/api/auth/login", { method: "POST", json: { email: "a@x.kr", password: "nope-nope" } }));
      expect(r.status).toBe(401);
    }
    const r = await login.POST(req("/api/auth/login", { method: "POST", json: { email: "a@x.kr", password: "password123" } }));
    expect(r.status).toBe(429);
  });

  it("승인 대기 사용자는 requireUser가 403, allowPending이면 통과", async () => {
    await signup.POST(signupReq("a@x.kr"));
    const res = await signup.POST(signupReq("b@x.kr"));
    const r = req("/x", { cookie: cookieFrom(res) });
    expect(() => auth.requireUser(r)).toThrow("운영자 승인을 기다리고 있어요");
    expect(auth.requireUser(r, { allowPending: true }).email).toBe("b@x.kr");
  });

  it("정지하면 같은 세션의 다음 요청이 403", async () => {
    await signup.POST(signupReq("a@x.kr"));
    const res = await signup.POST(signupReq("b@x.kr"));
    const u = users.findUserByEmail("b@x.kr")!;
    users.updateUser(u.id, { status: "active" });
    const r = () => req("/x", { cookie: cookieFrom(res) });
    expect(auth.requireUser(r()).id).toBe(u.id);
    users.updateUser(u.id, { status: "suspended" });
    expect(() => auth.requireUser(r())).toThrow("이용이 정지된 계정이에요");
  });

  it("쿠키가 없거나 로그아웃한 세션은 401", async () => {
    expect(() => auth.requireUser(req("/x"))).toThrow(auth.UnauthorizedError);
    const res = await signup.POST(signupReq("a@x.kr"));
    const cookie = cookieFrom(res);
    await logout.POST(req("/api/auth/logout", { method: "POST", cookie }));
    expect(() => auth.requireUser(req("/x", { cookie }))).toThrow(auth.UnauthorizedError);
  });

  it("requireAdmin은 일반 회원에게 403", async () => {
    await signup.POST(signupReq("a@x.kr"));
    const res = await signup.POST(signupReq("b@x.kr"));
    users.updateUser(users.findUserByEmail("b@x.kr")!.id, { status: "active" });
    expect(() => auth.requireAdmin(req("/x", { cookie: cookieFrom(res) }))).toThrow(auth.ForbiddenError);
  });
});

describe("운영자 지정 (검토 반영)", () => {
  beforeEach(() => store.resetForTests());
  it("ADMIN_EMAIL이 있으면 그 이메일만 운영자가 되고, 다른 첫 가입자는 승인 대기", async () => {
    process.env.ADMIN_EMAIL = "boss@x.kr";
    try {
      await signup.POST(signupReq("bot@x.kr"));
      expect(users.findUserByEmail("bot@x.kr")).toMatchObject({ role: "member", status: "pending" });
      await signup.POST(signupReq("Boss@x.kr"));
      expect(users.findUserByEmail("boss@x.kr")).toMatchObject({ role: "admin", status: "active" });
    } finally {
      delete process.env.ADMIN_EMAIL;
    }
  });
});
