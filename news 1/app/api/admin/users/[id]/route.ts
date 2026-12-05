import { deleteAccount } from "@/lib/account";
import { requireAdmin } from "@/lib/auth";
import { BadRequestError, handle, NotFoundError } from "@/lib/errors";
import { getUser, updateUser, type UserPatch } from "@/lib/users";

export const runtime = "nodejs";

const STATUSES = ["pending", "active", "suspended"];
const PLANS = ["free", "paid"];

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = requireAdmin(req);
    const { id } = await params;
    if (!getUser(id)) throw new NotFoundError("회원을 찾을 수 없어요");
    const body = (await req.json().catch(() => ({}))) as { status?: string; plan?: string };
    const patch: UserPatch = {};
    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) throw new BadRequestError("상태 값이 올바르지 않아요.");
      if (id === admin.id && body.status !== "active") throw new BadRequestError("운영자 자신은 정지할 수 없어요.");
      patch.status = body.status as UserPatch["status"];
    }
    if (body.plan !== undefined) {
      if (!PLANS.includes(body.plan)) throw new BadRequestError("요금제 값이 올바르지 않아요.");
      patch.plan = body.plan as UserPatch["plan"];
    }
    const u = updateUser(id, patch)!;
    return { id: u.id, status: u.status, plan: u.plan };
  });
}

/** 운영자가 회원을 삭제한다 (그 회원의 자료도 모두 지운다). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = requireAdmin(req);
    const { id } = await params;
    if (id === admin.id) throw new BadRequestError("운영자 자신은 삭제할 수 없어요.");
    if (!getUser(id)) throw new NotFoundError("회원을 찾을 수 없어요");
    deleteAccount(id);
    return { ok: true };
  });
}
