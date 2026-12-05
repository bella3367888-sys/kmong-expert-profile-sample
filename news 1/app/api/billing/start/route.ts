import { requireUser } from "@/lib/auth";
import { startBilling } from "@/lib/billing";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => startBilling(requireUser(req).id));
}
