import { timingSafeEqual } from "node:crypto";
import { handle } from "@/lib/errors";
import { HttpError, UnauthorizedError } from "@/lib/httpErrors";
import { receiveRaw } from "@/lib/press/inbound";

export const runtime = "nodejs";

const MAX_BYTES = 30 * 1024 * 1024;

function secretOk(given: string | null): boolean {
  const expected = process.env.INBOUND_SECRET;
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cloudflare Email Worker가 전달 메일 원문을 보내는 곳. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!secretOk(req.headers.get("x-inbound-secret"))) throw new UnauthorizedError("허용되지 않은 요청이에요.");
    const raw = Buffer.from(await req.arrayBuffer());
    if (raw.length > MAX_BYTES) throw new HttpError(413, "메일이 너무 커요.");
    return receiveRaw(raw, req.headers.get("x-rcpt-to") ?? "");
  });
}
