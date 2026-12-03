import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useTempData, makeUser } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const { reserve, usageSummary, monthlyCost } = await import("@/lib/quota");
const { getConfig, setConfig } = await import("@/lib/config");
const { withMeter, recordUsage, costUsd } = await import("@/lib/meter");
const { QuotaError } = await import("@/lib/httpErrors");
const users = await import("@/lib/users");

describe("요금제 한도", () => {
  beforeEach(async () => {
    store.resetForTests();
    await makeUser("admin@x.kr");
  });
  afterEach(() => vi.useRealTimers());

  it("기본값", () => {
    expect(getConfig()).toMatchObject({
      free_daily_press: 5, paid_monthly_press: 300, paid_monthly_ad: 60, paid_monthly_critique: 30, style_trials: 3, monthly_cost_cap_usd: 200,
    });
  });

  it("무료 보도자료는 하루 5건, 6건째는 막힌다", async () => {
    const { user } = await makeUser("f@x.kr");
    for (let i = 0; i < 5; i++) reserve(user, "press").commit("a" + i);
    expect(() => reserve(user, "press")).toThrow(QuotaError);
    expect(usageSummary(user)).toMatchObject({ plan: "free", period: "day", pressLeft: 0 });
  });

  it("되돌린 예약은 세지 않는다", async () => {
    const { user } = await makeUser("f@x.kr");
    for (let i = 0; i < 5; i++) reserve(user, "press").release();
    expect(() => reserve(user, "press")).not.toThrow();
  });

  it("남은 1건에 두 요청이 오면 하나만 통과한다", async () => {
    setConfig({ free_daily_press: 1 });
    const { user } = await makeUser("f@x.kr");
    const results = await Promise.allSettled([Promise.resolve().then(() => reserve(user, "press")), Promise.resolve().then(() => reserve(user, "press"))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("하루 경계는 한국 시간 자정", async () => {
    setConfig({ free_daily_press: 1 });
    const { user } = await makeUser("f@x.kr");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T14:59:00Z")); // KST 23:59
    reserve(user, "press").commit("a");
    expect(() => reserve(user, "press")).toThrow(QuotaError);
    vi.setSystemTime(new Date("2026-12-03T15:01:00Z")); // KST 다음 날 00:01
    expect(() => reserve(user, "press")).not.toThrow();
  });

  it("유료는 월 한도, 한국 시간 1일에 새로 시작", async () => {
    setConfig({ paid_monthly_press: 2 });
    const { user } = await makeUser("p@x.kr", { plan: "paid" });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T14:00:00Z")); // KST 12/31 23:00
    reserve(user, "press").commit("a");
    reserve(user, "press").commit("b");
    expect(() => reserve(user, "press")).toThrow(QuotaError);
    vi.setSystemTime(new Date("2026-12-31T15:30:00Z")); // KST 1/1 00:30
    expect(() => reserve(user, "press")).not.toThrow();
    expect(usageSummary(user).period).toBe("month");
  });

  it("무료 사용자는 홍보·지적기사를 쓸 수 없다", async () => {
    const { user } = await makeUser("f@x.kr");
    expect(() => reserve(user, "ad")).toThrow("유료 기능이에요");
    expect(() => reserve(user, "critique")).toThrow("유료 기능이에요");
    const { user: paid } = await makeUser("p@x.kr", { plan: "paid" });
    expect(() => reserve(paid, "ad")).not.toThrow();
  });

  it("무료 문체 체험은 계정당 3회, 실패하면 되돌린다", async () => {
    const { user } = await makeUser("f@x.kr");
    reserve(user, "style").release();
    for (let i = 0; i < 3; i++) reserve(users.getUser(user.id)!, "style").commit("s" + i);
    expect(() => reserve(users.getUser(user.id)!, "style")).toThrow(QuotaError);
    expect(usageSummary(users.getUser(user.id)!).styleTrialsLeft).toBe(0);
  });

  it("이번 달 전체 비용이 상한에 닿으면 무료 기능을 멈춘다 (유료는 계속)", async () => {
    setConfig({ monthly_cost_cap_usd: 1 });
    const { user } = await makeUser("f@x.kr");
    const { user: paid } = await makeUser("p@x.kr", { plan: "paid" });
    await withMeter({ userId: paid.id, kind: "press" }, async () => {
      recordUsage("claude-opus-5-5", { input_tokens: 100_000, output_tokens: 40_000 });
    });
    expect(monthlyCost().total).toBeCloseTo(1.2);
    expect(() => reserve(user, "press")).toThrow("무료 사용량");
    expect(() => reserve(paid, "press")).not.toThrow();
  });
});

describe("비용 계산", () => {
  it("모델별 단가", () => {
    expect(costUsd("claude-opus-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(24);
    expect(costUsd("claude-sonnet-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(12);
    expect(costUsd("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(0.6);
    expect(costUsd("claude-opus-5-5", { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.4);
  });

  it("계량 밖의 호출은 기록하지 않는다", async () => {
    store.resetForTests();
    recordUsage("claude-opus-5-5", { input_tokens: 10, output_tokens: 10 });
    expect(monthlyCost().total).toBe(0);
  });
});

describe("건수에 안 들어가는 AI 호출도 예산으로 막는다 (검토 반영)", async () => {
  const { assertBudget, BUDGET_DAILY } = await import("@/lib/quota");
  beforeEach(async () => {
    store.resetForTests();
    await makeUser("admin@x.kr");
  });

  it("다시 검증은 하루 한도를 넘으면 402", async () => {
    const { user } = await makeUser("f@x.kr");
    for (let i = 0; i < BUDGET_DAILY.free.verify; i++) {
      assertBudget(user, "verify");
      await withMeter({ userId: user.id, kind: "verify" }, async () => recordUsage("claude-sonnet-5-5", { input_tokens: 10, output_tokens: 10 }));
    }
    expect(() => assertBudget(user, "verify")).toThrow(QuotaError);
  });

  it("문체 분석도 하루 한도", async () => {
    const { user } = await makeUser("f@x.kr");
    for (let i = 0; i < BUDGET_DAILY.free.style_analyze; i++) {
      await withMeter({ userId: user.id, kind: "style_analyze" }, async () => recordUsage("claude-opus-5-5", { input_tokens: 10, output_tokens: 10 }));
    }
    expect(() => assertBudget(user, "style_analyze")).toThrow(QuotaError);
  });

  it("월 비용 상한에 닿으면 무료 사용자의 검증·문체 분석도 멈춘다", async () => {
    setConfig({ monthly_cost_cap_usd: 1 });
    const { user } = await makeUser("f@x.kr");
    const { user: paid } = await makeUser("p@x.kr", { plan: "paid" });
    await withMeter({ userId: paid.id, kind: "press" }, async () => recordUsage("claude-opus-5-5", { input_tokens: 100_000, output_tokens: 40_000 }));
    expect(() => assertBudget(user, "verify")).toThrow("무료 사용량");
    expect(() => assertBudget(user, "style_analyze")).toThrow("무료 사용량");
    expect(() => assertBudget(paid, "verify")).not.toThrow();
  });
});
