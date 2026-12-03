import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { getArticle, saveArticle } from "@/lib/store";
import type { Draft } from "@/lib/types";
import { verifyDraft } from "@/lib/verify";
import { withMeter } from "@/lib/meter";
import { assertBudget } from "@/lib/quota";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = requireUser(req);
    const a = getArticle(user.id, (await params).id);
    if (!a) throw new NotFoundError("기사를 찾을 수 없습니다");
    assertBudget(user, "verify");
    const body = (await req.json().catch(() => ({}))) as { draft?: Draft };
    const draft = body.draft ?? a.draft;
    if (!draft) throw new NotFoundError("기사를 찾을 수 없습니다");
    const next = { ...a, draft: await withMeter({ userId: user.id, kind: "verify" }, () => verifyDraft(draft, a.sources)) };
    saveArticle(user.id, next);
    return next;
  });
}
