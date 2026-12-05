import { clearSessionCookie, destroySession, tokenFromRequest } from "@/lib/auth";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const token = tokenFromRequest(req);
    if (token) destroySession(token);
    const res = Response.json({ ok: true });
    res.headers.append("set-cookie", clearSessionCookie());
    return res;
  });
}
