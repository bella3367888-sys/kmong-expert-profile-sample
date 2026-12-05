import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { writeCritiqueDraft } from "@/lib/critique/draft";
import { findIssues } from "@/lib/critique/issues";
import * as research from "@/lib/critique/research";
import { saveSession } from "@/lib/critique/session";
import { BadRequestError, handle } from "@/lib/errors";
import { HttpError } from "@/lib/httpErrors";
import { withMeter } from "@/lib/meter";
import { assertBudget, withQuota } from "@/lib/quota";
import { saveArticle } from "@/lib/store";
import { getStyle, hasStyle, styleBlock } from "@/lib/style";
import type { Article, Length } from "@/lib/types";
import { verifyDraft } from "@/lib/verify";

export const runtime = "nodejs";
export const maxDuration = 600;

const LENGTHS: Length[] = ["short", "normal", "long"];

/** 기관 이름만 넣으면: 공식 기록 찾기 → 사안 고르기(가장 중요한 것) → 초안·반론 질문·근거. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const b = (await req.json().catch(() => ({}))) as { target?: string; keywords?: string; length?: string };
    const target = String(b.target ?? "").trim();
    if (!target) throw new BadRequestError("지자체나 출입처 이름을 넣어 주세요.");
    const length = LENGTHS.includes(b.length as Length) ? (b.length as Length) : "normal";
    assertBudget(user, "critique_search");
    const found = await withMeter({ userId: user.id, kind: "critique_search" }, () => research.researchOfficial(target, String(b.keywords ?? "")));
    if (!found.sources.length) throw new HttpError(422, `${target}에 대한 공식 기록(의회·감사·재정·공시·국감)을 찾지 못했어요. 이름을 정확히 쓰거나 키워드를 더해 보세요.`);
    const issues = await withMeter({ userId: user.id, kind: "critique_search" }, () => findIssues(found.sources, 1));
    if (!issues.length) throw new HttpError(422, "공식 기록은 찾았지만 기사로 지적할 만한 사안을 고르지 못했어요. 키워드를 더해 다시 시도해 보세요.");
    const profile = getStyle(user.id);
    const style = hasStyle(profile) ? styleBlock(profile) : undefined;
    const verified = await withQuota(user, "critique", () =>
      withMeter({ userId: user.id, kind: "critique" }, async () => verifyDraft(await writeCritiqueDraft(found.sources, issues[0], { length, style }), found.sources)),
    );
    const draft = { ...verified, body: [...verified.body, { text: `[반론 확인 구간: ${target} 홍보팀/담당부서 질의 필요]`, sourceIds: [], status: "partial" as const, note: "출고 전 반론 확인" }] };
    const article: Article = {
      id: randomUUID(), userId: user.id, kind: "critique", agencyId: null, title: draft.headline || issues[0].title, createdAt: new Date().toISOString(),
      length, sources: found.sources, photos: [], draft,
    };
    saveArticle(user.id, article);
    const sessionId = saveSession(user.id, { input: { agency: target, keywords: String(b.keywords ?? ""), days: 365, tips: "", urls: [] }, sources: found.sources, issues });
    return { article, otherIssues: issues.slice(1).map((i) => ({ title: i.title, summary: i.summary })), sessionId };
  });
}
