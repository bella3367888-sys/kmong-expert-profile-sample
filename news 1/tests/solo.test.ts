import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { useTempData, req, cookieFrom } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const users = await import("@/lib/users");
const signup = await import("@/app/api/auth/signup/route");
const me = await import("@/app/api/auth/me/route");
const { reserve, assertBudget } = await import("@/lib/quota");
const { setConfig } = await import("@/lib/config");
const { withMeter, recordUsage } = await import("@/lib/meter");

const body = (email: string) => ({ email, password: "password123", name: "홍길동", outlet: "전남매일", regions: ["목포"], phone: "" });

describe("혼자 쓰는 모드 (NW_MODE 기본값)", () => {
  beforeEach(() => {
    store.resetForTests();
    delete process.env.NW_MODE;
  });
  afterEach(() => {
    process.env.NW_MODE = "service";
  });

  it("첫 가입자만 받고, 그다음 가입은 막는다", async () => {
    expect((await signup.POST(req("/x", { method: "POST", json: body("me@x.kr") }))).status).toBe(200);
    expect(users.findUserByEmail("me@x.kr")).toMatchObject({ role: "admin", status: "active", plan: "paid" });
    const second = await signup.POST(req("/x", { method: "POST", json: body("other@x.kr") }));
    expect(second.status).toBe(400);
    expect((await second.json()).error).toContain("혼자 쓰는");
  });

  it("사용 한도와 비용 상한이 걸리지 않는다", async () => {
    await signup.POST(req("/x", { method: "POST", json: body("me@x.kr") }));
    const u = users.findUserByEmail("me@x.kr")!;
    setConfig({ paid_monthly_press: 1, paid_monthly_ad: 0, monthly_cost_cap_usd: 0 });
    for (let i = 0; i < 5; i++) reserve(u, "press").commit();
    expect(() => reserve(u, "ad")).not.toThrow();
    for (let i = 0; i < 300; i++) await withMeter({ userId: u.id, kind: "verify" }, async () => recordUsage("claude-sonnet-5-5", { input_tokens: 1, output_tokens: 1 }));
    expect(() => assertBudget(u, "verify")).not.toThrow();
  });

  it("me 응답에 모드가 들어 있다", async () => {
    const res = await signup.POST(req("/x", { method: "POST", json: body("me@x.kr") }));
    const m = await (await me.GET(req("/x", { cookie: cookieFrom(res) }))).json();
    expect(m.mode).toBe("solo");
  });
});
