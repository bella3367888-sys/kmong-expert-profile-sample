import { deleteAccount } from "@/lib/account";
import { clearSessionCookie, requireUser, verifyPassword } from "@/lib/auth";
import { BadRequestError, handle } from "@/lib/errors";
import { passwordHashOf } from "@/lib/users";

export const runtime = "nodejs";

/** 회원 탈퇴: 비밀번호를 다시 확인하고 내 자료를 모두 지운다. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const user = requireUser(req, { allowPending: true });
    if (user.role === "admin") throw new BadRequestError("운영자 계정은 탈퇴할 수 없어요.");
    const body = (await req.json().catch(() => ({}))) as { password?: string };
    const rec = passwordHashOf(user.email);
    if (!rec || !(await verifyPassword(String(body.password ?? ""), rec.hash))) throw new BadRequestError("비밀번호가 맞지 않아요.");
    deleteAccount(user.id);
    const res = Response.json({ ok: true });
    res.headers.append("set-cookie", clearSessionCookie());
    return res;
  });
}
