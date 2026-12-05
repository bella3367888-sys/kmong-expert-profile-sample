import { requireUser } from "@/lib/auth";
import { gatherMaterials } from "@/lib/critique/gather";
import { findIssues } from "@/lib/critique/issues";
import { saveSession } from "@/lib/critique/session";
import { BadRequestError, handle } from "@/lib/errors";
import { QuotaError } from "@/lib/httpErrors";
import { withMeter } from "@/lib/meter";
import { assertBudget } from "@/lib/quota";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 자료를 모으고 지적 사안 후보를 찾는다. 비용은 기록하되 건수는 초안을 만들 때 센다. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    if (user.plan !== "paid") throw new QuotaError("유료 기능이에요. 요금 안내에서 유료로 바꾸면 쓸 수 있어요.");
    assertBudget(user, "critique_search");
    const b = (await req.json().catch(() => ({}))) as { agency?: string; keywords?: string; days?: number; tips?: string; urls?: string[] };
    const input = {
      agency: String(b.agency ?? "").trim(),
      keywords: String(b.keywords ?? "").trim(),
      days: Math.max(1, Math.min(Number(b.days) || 30, 365)),
      tips: String(b.tips ?? ""),
      urls: Array.isArray(b.urls) ? b.urls.map(String).map((u) => u.trim()).filter(Boolean) : [],
    };
    if (!input.agency) throw new BadRequestError("기관 이름을 입력해 주세요.");
    const sources = await gatherMaterials(input);
    if (!sources.length) throw new BadRequestError("찾은 자료가 없어요. 키워드를 바꾸거나 기간을 늘려 보세요.");
    const issues = await withMeter({ userId: user.id, kind: "critique_search" }, () => findIssues(sources));
    return { sessionId: saveSession(user.id, { input, sources, issues }), sources, issues };
  });
}
