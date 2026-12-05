import { createSession, sessionCookie } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { publicUser } from "@/lib/publicUser";
import { createUser, type SignupInput } from "@/lib/users";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json().catch(() => ({}))) as SignupInput;
    const user = await createUser(body);
    const res = Response.json({ user: publicUser(user) });
    res.headers.append("set-cookie", sessionCookie(createSession(user.id)));
    return res;
  });
}
