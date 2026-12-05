import { requireUser, verifyPassword } from "@/lib/auth";
import { BadRequestError, handle } from "@/lib/errors";
import { passwordHashOf, setPassword } from "@/lib/users";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req, { allowPending: true });
    const body = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
    const rec = passwordHashOf(user.email);
    if (!rec || !(await verifyPassword(String(body.current ?? ""), rec.hash))) throw new BadRequestError("지금 비밀번호가 맞지 않아요.");
    await setPassword(user.id, String(body.next ?? ""));
    return { ok: true };
  });
}
