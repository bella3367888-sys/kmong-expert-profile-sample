import { randomUUID } from "node:crypto";
import { parseAgency } from "@/lib/agencyInput";
import { handle } from "@/lib/errors";
import { listAgencies, saveAgency } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  return handle(async () => listAgencies());
}

export async function POST(req: Request) {
  return handle(async () => {
    const a = parseAgency(await req.json(), randomUUID());
    saveAgency(a);
    return a;
  });
}
