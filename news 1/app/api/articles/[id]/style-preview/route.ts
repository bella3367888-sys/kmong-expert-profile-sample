import { requireUser } from "@/lib/auth";
import { BadRequestError, handle, NotFoundError } from "@/lib/errors";
import { withMeter } from "@/lib/meter";
import { writePressDraft } from "@/lib/pressDraft";
import { withQuota } from "@/lib/quota";
import { getArticle, saveArticle } from "@/lib/store";
import { getStyle, hasStyle, styleBlock } from "@/lib/style";
import { verifyDraft } from "@/lib/verify";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 같은 자료로 "내 문체" 버전을 만들어 나란히 비교할 수 있게 저장한다. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = requireUser(req);
    const a = getArticle(user.id, (await params).id);
    if (!a) throw new NotFoundError("기사를 찾을 수 없습니다");
    if (a.kind !== "press") throw new BadRequestError("보도자료 기사에서만 비교할 수 있어요.");
    const style = getStyle(user.id);
    if (!hasStyle(style)) throw new BadRequestError("먼저 내 문체를 등록해 주세요.");
    const styleDraft = await withQuota(user, "style", () =>
      withMeter({ userId: user.id, kind: "style" }, async () =>
        verifyDraft(await writePressDraft(a.sources, { length: a.length, agencyName: null, tier: "pro", style: styleBlock(style) }), a.sources),
      ),
    );
    const next = { ...a, styleDraft };
    saveArticle(user.id, next);
    return next;
  });
}
