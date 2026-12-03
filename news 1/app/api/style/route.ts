import { requireUser } from "@/lib/auth";
import { BadRequestError, handle } from "@/lib/errors";
import { withMeter } from "@/lib/meter";
import { assertBudget } from "@/lib/quota";
import { analyzeStyle, getStyle, MIN_SAMPLES, saveStyle, type StyleSummary } from "@/lib/style";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    return getStyle(user.id) ?? { samples: [], summary: null };
  });
}

/** 샘플·요약을 직접 고쳐 저장 */
export async function PUT(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { samples?: unknown; summary?: StyleSummary | null };
    const samples = Array.isArray(body.samples) ? body.samples.filter((s): s is string => typeof s === "string") : undefined;
    return saveStyle(user.id, { ...(samples ? { samples } : {}), ...(body.summary !== undefined ? { summary: body.summary } : {}) });
  });
}

/** 샘플을 저장하고 문체를 분석한다 (건수에는 넣지 않고 비용만 기록) */
export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { samples?: unknown };
    const samples = Array.isArray(body.samples) ? body.samples.filter((s): s is string => typeof s === "string" && s.trim() !== "") : [];
    if (samples.length < MIN_SAMPLES) throw new BadRequestError(`내 기사를 ${MIN_SAMPLES}편 이상 넣어 주세요.`);
    assertBudget(user, "style_analyze");
    const summary = await withMeter({ userId: user.id, kind: "style_analyze" }, () => analyzeStyle(samples));
    return saveStyle(user.id, { samples, summary });
  });
}
