import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { listInbox } from "@/lib/mail";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const admin = requireAdmin(req);
    const d = Number(new URL(req.url).searchParams.get("days"));
    return listInbox(admin.id, Number.isFinite(d) && d >= 1 && d <= 14 ? Math.round(d) : undefined);
  });
}
