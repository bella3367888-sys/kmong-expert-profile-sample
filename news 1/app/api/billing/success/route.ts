import { requireUser } from "@/lib/auth";
import { issueBillingKey } from "@/lib/billing";
import { BadRequestError, handle } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const b = (await req.json().catch(() => ({}))) as { authKey?: string; customerKey?: string };
    if (!b.authKey || !b.customerKey) throw new BadRequestError("결제 정보가 없어요.");
    await issueBillingKey(user.id, b.authKey, b.customerKey);
    return { ok: true };
  });
}
