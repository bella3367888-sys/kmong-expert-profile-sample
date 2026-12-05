import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { useTempData, cookieFrom } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const auth = await import("@/lib/auth");
const users = await import("@/lib/users");
const pair = await import("@/app/pair/route");
const { needsLogin } = await import("@/lib/origin");

const local = (path = "/x", cookie?: string) => new Request(`http://127.0.0.1:3000${path}`, { headers: { host: "127.0.0.1:3000", ...(cookie ? { cookie } : {}) } });
const lan = (path = "/x", cookie?: string) => new Request(`http://192.168.0.10:3000${path}`, { headers: { host: "192.168.0.10:3000", ...(cookie ? { cookie } : {}) } });

describe("혼자 쓰는 모드: 로그인 없이", () => {
  beforeEach(() => {
    store.resetForTests();
    delete process.env.NW_MODE;
  });
  afterEach(() => {
    process.env.NW_MODE = "service";
  });

  it("이 PC에서 열면 로그인 없이 운영자로 들어간다 (처음이면 계정을 저절로 만든다)", () => {
    const u = auth.requireUser(local());
    expect(u).toMatchObject({ role: "admin", status: "active", plan: "paid" });
    expect(auth.requireUser(local()).id).toBe(u.id);
    expect(users.listUsers()).toHaveLength(1);
  });

  it("같은 와이파이의 다른 기기는 QR(연결 코드) 없이 들어올 수 없다", () => {
    expect(() => auth.requireUser(lan())).toThrow(auth.UnauthorizedError);
  });

  it("PC 화면의 연결 코드로 핸드폰을 한 번 연결하면 1년 동안 로그인 없이 열린다", async () => {
    const u = auth.requireUser(local());
    const token = auth.createPairToken(u.id);
    const res = await pair.GET(lan(`/pair?t=${token}`));
    expect(res.status).toBe(307);
    const set = res.headers.get("set-cookie")!;
    expect(set).toContain("Max-Age=31536000");
    expect(auth.requireUser(lan("/x", cookieFrom(res))).id).toBe(u.id);
    const again = await pair.GET(lan(`/pair?t=${token}`));
    expect(again.headers.get("set-cookie") ?? "").not.toContain("nw_session=");
  });

  it("연결 코드 주소는 로그인 없이 열리는 경로", () => {
    expect(needsLogin("/pair")).toBe(false);
  });

  it("서비스 모드에서는 이 PC에서도 로그인이 필요하다", () => {
    process.env.NW_MODE = "service";
    expect(() => auth.requireUser(local())).toThrow(auth.UnauthorizedError);
  });
});
