import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { buildDigest } from "@/lib/press/digest";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const regions = (new URL(req.url).searchParams.get("regions") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return buildDigest(user.id, regions);
  });
}
