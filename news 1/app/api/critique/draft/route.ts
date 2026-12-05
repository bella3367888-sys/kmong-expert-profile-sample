import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { writeCritiqueDraft } from "@/lib/critique/draft";
import { getSession } from "@/lib/critique/session";
import { BadRequestError, handle, NotFoundError } from "@/lib/errors";
import { withMeter } from "@/lib/meter";
import { withQuota } from "@/lib/quota";
import { saveArticle } from "@/lib/store";
import { getStyle, hasStyle, styleBlock } from "@/lib/style";
import type { Article, Length } from "@/lib/types";
import { verifyDraft } from "@/lib/verify";

export const runtime = "nodejs";
export const maxDuration = 300;

const LENGTHS: Length[] = ["short", "normal", "long"];

export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const b = (await req.json().catch(() => ({}))) as { sessionId?: string; issueIndex?: number; length?: string };
    const session = b.sessionId ? getSession(user.id, b.sessionId) : null;
    if (!session) throw new NotFoundError("검색 결과를 찾을 수 없어요. 다시 검색해 주세요.");
    const issue = session.issues[Number(b.issueIndex)];
    if (!issue) throw new BadRequestError("사안을 골라 주세요.");
    const length = LENGTHS.includes(b.length as Length) ? (b.length as Length) : "normal";
    const profile = getStyle(user.id);
    const style = hasStyle(profile) ? styleBlock(profile) : undefined;
    const verified = await withQuota(user, "critique", () =>
      withMeter({ userId: user.id, kind: "critique" }, async () => verifyDraft(await writeCritiqueDraft(session.sources, issue, { length, style }), session.sources)),
    );
    const draft = {
      ...verified,
      body: [...verified.body, { text: `[반론 확인 구간: ${session.input.agency} 홍보팀/담당부서 질의 필요]`, sourceIds: [], status: "partial" as const, note: "출고 전 반론 확인" }],
    };
    const article: Article = {
      id: randomUUID(), userId: user.id, kind: "critique", agencyId: null, title: draft.headline || issue.title, createdAt: new Date().toISOString(),
      length, sources: session.sources, photos: [], draft,
    };
    saveArticle(user.id, article);
    return article;
  });
}
