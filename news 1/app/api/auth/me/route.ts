import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { appMode } from "@/lib/mode";
import { publicUser } from "@/lib/publicUser";
import { usageSummary } from "@/lib/quota";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req, { allowPending: true });
    return { user: publicUser(user), usage: usageSummary(user), mode: appMode() };
  });
}
