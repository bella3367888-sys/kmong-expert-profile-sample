import { requireAdmin } from "@/lib/auth";
import { sourceByCode } from "@/lib/crawl/agencies";
import { crawlAll, crawlStatus, setCrawlEnabled } from "@/lib/crawl/runner";
import { BadRequestError, handle } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 600;

export async function GET(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    return crawlStatus();
  });
}

/** {code, enabled}: 켜기·끄기 / {run: true, code?}: 지금 수집 (뒤에서 실행) */
export async function POST(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    const body = (await req.json().catch(() => ({}))) as { code?: string; enabled?: boolean; run?: boolean; wait?: boolean };
    if (body.code && !sourceByCode(body.code)) throw new BadRequestError("모르는 기관 코드예요.");
    if (body.run && body.wait) {
      const results = await crawlAll(fetch, body.code ? { codes: [body.code] } : {});
      return { done: true, results };
    }
    if (body.run) {
      void crawlAll(fetch, body.code ? { codes: [body.code] } : {}).catch(() => {});
      return { started: true };
    }
    if (!body.code || typeof body.enabled !== "boolean") throw new BadRequestError("기관과 켜기·끄기 값을 보내 주세요.");
    setCrawlEnabled(body.code, body.enabled);
    return { ok: true };
  });
}
