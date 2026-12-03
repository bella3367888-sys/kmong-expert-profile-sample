import { handle } from "@/lib/errors";
import { listInbox } from "@/lib/mail";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const d = Number(new URL(req.url).searchParams.get("days"));
    return listInbox(Number.isFinite(d) && d >= 1 && d <= 14 ? Math.round(d) : undefined);
  });
}
