import { createSession, login, sessionCookie } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { publicUser } from "@/lib/publicUser";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
    const user = await login(body.email ?? "", body.password ?? "");
    const res = Response.json({ user: publicUser(user) });
    res.headers.append("set-cookie", sessionCookie(createSession(user.id)));
    return res;
  });
}
