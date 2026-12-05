import { randomUUID } from "node:crypto";
import { getConfig } from "./config";
import { getDb } from "./db";
import { isSolo } from "./mode";
import { QuotaError } from "./httpErrors";
import type { UsageSummary } from "./quotaTypes";
import type { User } from "./users";

export type QuotaKind = "press" | "style" | "ad" | "critique";

const KST_MS = 9 * 3600_000;
const STALE_MS = 30 * 60_000;

/** 한국 시간 기준 오늘 0시 (UTC ISO). */
export function kstDayStart(now = Date.now()): string {
  const k = now + KST_MS;
  return new Date(k - (k % 86400_000) - KST_MS).toISOString();
}

/** 한국 시간 기준 이번 달 1일 0시 (UTC ISO). */
export function kstMonthStart(now = Date.now()): string {
  const k = new Date(now + KST_MS);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - KST_MS).toISOString();
}

export interface Reservation {
  id: string;
  commit(articleId?: string): void;
  release(): void;
}

function countUsed(userId: string, kind: string, since: string): number {
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  return (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM reservations WHERE user_id = ? AND kind = ? AND created_at >= ?
         AND (state = 'committed' OR (state = 'reserved' AND created_at >= ?))`,
      )
      .get(userId, kind, since, staleBefore) as { n: number }
  ).n;
}

export function monthlyCost(): { total: number; byUser: Record<string, number> } {
  const rows = getDb()
    .prepare("SELECT user_id, SUM(cost_usd) AS c FROM usage WHERE created_at >= ? GROUP BY user_id")
    .all(kstMonthStart()) as { user_id: string; c: number }[];
  const byUser = Object.fromEntries(rows.map((r) => [r.user_id, r.c]));
  return { total: rows.reduce((s, r) => s + r.c, 0), byUser };
}

/** 한도를 확인하고 1건을 예약한다. 작업이 실패하면 release(), 성공하면 commit(). */
export function reserve(user: User, kind: QuotaKind): Reservation {
  if (isSolo()) return { id: randomUUID(), commit: () => {}, release: () => {} }; // 혼자 쓰는 모드: 한도 없음
  const cfg = getConfig();
  const db = getDb();
  const paid = user.plan === "paid";
  if (!paid && (kind === "ad" || kind === "critique")) throw new QuotaError("유료 기능이에요. 요금 안내에서 유료로 바꾸면 쓸 수 있어요.");
  if (!paid && monthlyCost().total >= cfg.monthly_cost_cap_usd) {
    throw new QuotaError("이번 달 무료 사용량이 모두 찼어요. 다음 달에 다시 열리거나 유료로 이용할 수 있어요.");
  }
  const id = randomUUID();

  // 무료 사용자의 문체 체험: 계정당 횟수 (기간 없음)
  if (!paid && kind === "style") {
    const ok = db
      .prepare("UPDATE users SET style_trials_used = style_trials_used + 1 WHERE id = ? AND style_trials_used < ?")
      .run(user.id, cfg.style_trials).changes;
    if (!ok) throw new QuotaError(`내 문체 체험 ${cfg.style_trials}회를 모두 썼어요. 유료로 바꾸면 계속 쓸 수 있어요.`);
    let done = false;
    return {
      id,
      commit: () => { done = true; },
      release: () => {
        if (done) return;
        done = true;
        db.prepare("UPDATE users SET style_trials_used = MAX(style_trials_used - 1, 0) WHERE id = ?").run(user.id);
      },
    };
  }

  const counted = kind === "style" ? "press" : kind; // 유료의 문체 비교는 보도자료 1건으로 센다
  const limit = !paid
    ? cfg.free_daily_press
    : counted === "press" ? cfg.paid_monthly_press : counted === "ad" ? cfg.paid_monthly_ad : cfg.paid_monthly_critique;
  const since = paid ? kstMonthStart() : kstDayStart();
  db.transaction(() => {
    if (countUsed(user.id, counted, since) >= limit) {
      throw new QuotaError(paid ? "이번 달 사용 한도를 모두 썼어요. 운영자에게 문의해 주세요." : `오늘 무료 ${limit}건을 모두 썼어요. 내일 다시 쓰거나 유료로 바꿀 수 있어요.`);
    }
    db.prepare("INSERT INTO reservations (id, user_id, kind, created_at, state) VALUES (?, ?, ?, ?, 'reserved')").run(id, user.id, counted, new Date().toISOString());
  })();
  return {
    id,
    commit: () => { db.prepare("UPDATE reservations SET state = 'committed' WHERE id = ? AND state = 'reserved'").run(id); },
    release: () => { db.prepare("UPDATE reservations SET state = 'released' WHERE id = ? AND state = 'reserved'").run(id); },
  };
}

/** 예약하고 fn을 실행한다. 실패하면 되돌린다. */
export async function withQuota<T>(user: User, kind: QuotaKind, fn: () => Promise<T>): Promise<T> {
  const r = reserve(user, kind);
  try {
    const out = await fn();
    r.commit();
    return out;
  } catch (e) {
    r.release();
    throw e;
  }
}

export function usageSummary(user: User): UsageSummary {
  const cfg = getConfig();
  if (user.plan === "paid") {
    const since = kstMonthStart();
    return {
      plan: "paid",
      period: "month",
      pressLeft: Math.max(cfg.paid_monthly_press - countUsed(user.id, "press", since), 0),
      adLeft: Math.max(cfg.paid_monthly_ad - countUsed(user.id, "ad", since), 0),
      critiqueLeft: Math.max(cfg.paid_monthly_critique - countUsed(user.id, "critique", since), 0),
      styleTrialsLeft: null,
    };
  }
  return {
    plan: "free",
    period: "day",
    pressLeft: Math.max(cfg.free_daily_press - countUsed(user.id, "press", kstDayStart()), 0),
    adLeft: null,
    critiqueLeft: null,
    styleTrialsLeft: Math.max(cfg.style_trials - user.styleTrialsUsed, 0),
  };
}

/** 건수에 넣지 않는 AI 호출(다시 검증·문체 분석·지적기사 검색)의 하루 한도. */
export const BUDGET_DAILY = {
  free: { verify: 30, style_analyze: 5, critique_search: 0 },
  paid: { verify: 200, style_analyze: 20, critique_search: 30 },
} as const;
export type BudgetKind = keyof (typeof BUDGET_DAILY)["free"];

/** 하루 한도와 (무료 사용자는) 월 비용 상한을 확인한다. */
export function assertBudget(user: User, kind: BudgetKind): void {
  if (isSolo()) return;
  const paid = user.plan === "paid";
  if (!paid && monthlyCost().total >= getConfig().monthly_cost_cap_usd) {
    throw new QuotaError("이번 달 무료 사용량이 모두 찼어요. 다음 달에 다시 열리거나 유료로 이용할 수 있어요.");
  }
  const limit = BUDGET_DAILY[paid ? "paid" : "free"][kind];
  const used = (getDb()
    .prepare("SELECT COUNT(*) AS n FROM usage WHERE user_id = ? AND kind = ? AND created_at >= ?")
    .get(user.id, kind, kstDayStart()) as { n: number }).n;
  if (used >= limit) throw new QuotaError(limit === 0 ? "유료 기능이에요." : "오늘 쓸 수 있는 횟수를 모두 썼어요. 내일 다시 시도해 주세요.");
}
