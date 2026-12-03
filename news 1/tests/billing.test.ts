import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const billing = await import("@/lib/billing");
const users = await import("@/lib/users");
const { setConfig } = await import("@/lib/config");
const { getDb } = await import("@/lib/db");
const startRoute = await import("@/app/api/billing/start/route");
const successRoute = await import("@/app/api/billing/success/route");
const cancelRoute = await import("@/app/api/billing/cancel/route");

function tossFetch(opts: { failCharge?: boolean } = {}) {
  const calls: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
  const f = async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init?.body ?? "{}")), auth: new Headers(init?.headers).get("authorization") });
    if (url.endsWith("/v1/billing/authorizations/issue")) return Response.json({ billingKey: "BILLKEY-SECRET-123", customerKey: "c", card: { number: "1234****" } });
    if (url.includes("/v1/billing/")) {
      return opts.failCharge ? Response.json({ code: "REJECT_CARD_COMPANY", message: "카드사 거절" }, { status: 400 }) : Response.json({ status: "DONE", paymentKey: "pk1" });
    }
    return new Response("{}", { status: 404 });
  };
  return { f: f as unknown as typeof fetch, calls };
}

describe("정기결제", () => {
  let u: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    process.env.TOSS_CLIENT_KEY = "test_ck";
    process.env.TOSS_SECRET_KEY = "test_sk";
    process.env.BILLING_ENC_KEY = "billing-enc-key-for-tests";
    process.env.APP_URL = "https://news.example.kr";
    setConfig({ price_krw: 20000 });
    await makeUser("admin@x.kr");
    u = await makeUser("f@x.kr");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("키가 없으면 결제가 준비되지 않았다고 400", async () => {
    delete process.env.TOSS_SECRET_KEY;
    const res = await startRoute.GET(req("/x", { cookie: u.cookie }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("결제가 아직 준비되지 않았어요");
  });

  it("시작하면 클라이언트 키와 고객 키, 돌아올 주소를 준다", async () => {
    const r = await (await startRoute.GET(req("/x", { cookie: u.cookie }))).json();
    expect(r).toMatchObject({ clientKey: "test_ck", amount: 20000, successUrl: "https://news.example.kr/plans/success", failUrl: "https://news.example.kr/plans?fail=1" });
    expect(r.customerKey).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  });

  it("카드 등록 성공 → 첫 결제 → 유료, 빌링키 원문은 DB에 없다", async () => {
    const { f, calls } = tossFetch();
    vi.stubGlobal("fetch", f);
    const { customerKey } = await (await startRoute.GET(req("/x", { cookie: u.cookie }))).json();
    const res = await successRoute.POST(req("/x", { method: "POST", cookie: u.cookie, json: { authKey: "auth1", customerKey } }));
    expect(res.status).toBe(200);
    expect(users.getUser(u.user.id)!.plan).toBe("paid");
    expect(calls[0].auth).toBe("Basic " + Buffer.from("test_sk:").toString("base64"));
    expect(calls[1]).toMatchObject({ body: { customerKey, amount: 20000 } });
    const dump = JSON.stringify(getDb().prepare("SELECT * FROM billing").all());
    expect(dump).not.toContain("BILLKEY-SECRET-123");
  });

  it("다른 사람의 고객 키로는 등록할 수 없다", async () => {
    const other = await makeUser("o@x.kr");
    vi.stubGlobal("fetch", tossFetch().f);
    const { customerKey } = await (await startRoute.GET(req("/x", { cookie: other.cookie }))).json();
    expect((await successRoute.POST(req("/x", { method: "POST", cookie: u.cookie, json: { authKey: "a", customerKey } }))).status).toBe(400);
  });

  it("다음 달 결제일에 청구, 실패가 3일 넘으면 무료로", async () => {
    const ok = tossFetch();
    vi.stubGlobal("fetch", ok.f);
    const { customerKey } = await (await startRoute.GET(req("/x", { cookie: u.cookie }))).json();
    await successRoute.POST(req("/x", { method: "POST", cookie: u.cookie, json: { authKey: "a", customerKey } }));
    const in1m = new Date(Date.now() + 32 * 86400_000);
    const bad = tossFetch({ failCharge: true });
    await billing.chargeDue(in1m, bad.f);
    expect(users.getUser(u.user.id)!.plan).toBe("paid");
    await billing.chargeDue(new Date(in1m.getTime() + 2 * 86400_000), bad.f);
    expect(users.getUser(u.user.id)!.plan).toBe("paid");
    await billing.chargeDue(new Date(in1m.getTime() + 4 * 86400_000), bad.f);
    expect(users.getUser(u.user.id)!.plan).toBe("free");
  });

  it("해지하면 다음 결제 없이 기간 끝에 무료로", async () => {
    const ok = tossFetch();
    vi.stubGlobal("fetch", ok.f);
    const { customerKey } = await (await startRoute.GET(req("/x", { cookie: u.cookie }))).json();
    await successRoute.POST(req("/x", { method: "POST", cookie: u.cookie, json: { authKey: "a", customerKey } }));
    expect((await cancelRoute.POST(req("/x", { method: "POST", cookie: u.cookie }))).status).toBe(200);
    expect(users.getUser(u.user.id)!.plan).toBe("paid");
    const before = ok.calls.length;
    await billing.chargeDue(new Date(Date.now() + 32 * 86400_000), ok.f);
    expect(ok.calls.length).toBe(before);
    expect(users.getUser(u.user.id)!.plan).toBe("free");
  });

  it("빌링키 암호는 INBOUND_SECRET과 따로이고, 한 명의 키가 깨져도 다른 회원 결제는 계속된다", async () => {
    const ok = tossFetch();
    vi.stubGlobal("fetch", ok.f);
    const other = await makeUser("o@x.kr");
    for (const who of [u, other]) {
      const { customerKey } = await (await startRoute.GET(req("/x", { cookie: who.cookie }))).json();
      await successRoute.POST(req("/x", { method: "POST", cookie: who.cookie, json: { authKey: "a", customerKey } }));
    }
    process.env.INBOUND_SECRET = "rotated-secret";
    getDb().prepare("UPDATE billing SET billing_key_enc = 'broken.data.x' WHERE user_id = ?").run(u.user.id);
    const before = ok.calls.length;
    await billing.chargeDue(new Date(Date.now() + 32 * 86400_000), ok.f);
    expect(ok.calls.length).toBe(before + 1);
    const st = getDb().prepare("SELECT status FROM billing WHERE user_id = ?").get(u.user.id) as { status: string };
    expect(st.status).toBe("failed");
  });

  it("BILLING_ENC_KEY가 없으면 결제를 시작하지 않는다", async () => {
    delete process.env.BILLING_ENC_KEY;
    expect((await startRoute.GET(req("/x", { cookie: u.cookie }))).status).toBe(400);
  });
});
