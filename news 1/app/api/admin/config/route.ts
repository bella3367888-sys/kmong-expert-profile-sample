import { requireAdmin } from "@/lib/auth";
import { getConfig, setConfig, type PlanConfig } from "@/lib/config";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    return getConfig();
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    return setConfig((await req.json().catch(() => ({}))) as Partial<PlanConfig>);
  });
}
