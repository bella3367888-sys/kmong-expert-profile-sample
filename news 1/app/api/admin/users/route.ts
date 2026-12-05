import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { getDb } from "@/lib/db";
import { kstMonthStart, monthlyCost } from "@/lib/quota";
import { listUsers } from "@/lib/users";

export const runtime = "nodejs";

/** 회원 목록과 이번 달 사용량. 회원의 기사 제목·본문은 절대 포함하지 않는다. */
export async function GET(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    const cost = monthlyCost();
    const counts = Object.fromEntries(
      (getDb()
        .prepare("SELECT user_id, COUNT(*) AS n FROM reservations WHERE state = 'committed' AND created_at >= ? GROUP BY user_id")
        .all(kstMonthStart()) as { user_id: string; n: number }[]).map((r) => [r.user_id, r.n]),
    );
    const users = listUsers().map((u) => ({
      id: u.id, email: u.email, name: u.name, outlet: u.outlet, regions: u.regions, phone: u.phone, role: u.role,
      status: u.status, plan: u.plan, createdAt: u.createdAt, monthCostUsd: cost.byUser[u.id] ?? 0, monthCount: counts[u.id] ?? 0,
    }));
    return { users, monthTotalUsd: cost.total };
  });
}
