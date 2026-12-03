import { randomUUID } from "node:crypto";
import { parseAgency } from "@/lib/agencyInput";
import { requireAdmin, requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { listAgencies, saveAgency } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    requireUser(req);
    return listAgencies();
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    const a = parseAgency(await req.json(), randomUUID());
    saveAgency(a);
    return a;
  });
}
