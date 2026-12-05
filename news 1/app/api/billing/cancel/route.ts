import { requireUser } from "@/lib/auth";
import { billingStatus, cancelBilling } from "@/lib/billing";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => billingStatus(requireUser(req).id) ?? { status: "none", nextChargeAt: null, amount: 0 });
}

export async function POST(req: Request) {
  return handle(async () => {
    cancelBilling(requireUser(req).id);
    return { ok: true };
  });
}
