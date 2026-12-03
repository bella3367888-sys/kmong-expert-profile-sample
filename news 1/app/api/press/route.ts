import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { listOtherMail, listPress } from "@/lib/press/pressStore";
import { usageSummary } from "@/lib/quota";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const q = new URL(req.url).searchParams;
    const days = Number(q.get("days"));
    const regions = (q.get("regions") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return {
      items: listPress(user.id, { days: Number.isFinite(days) && days >= 1 ? days : 3, regions, q: q.get("q") ?? undefined }),
      other: listOtherMail(user.id),
      usage: usageSummary(user),
    };
  });
}
