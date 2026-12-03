import { parseAgency } from "@/lib/agencyInput";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { deleteAgency, saveAgency } from "@/lib/store";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    requireAdmin(req);
    const a = parseAgency(await req.json(), (await params).id);
    saveAgency(a);
    return a;
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    requireAdmin(req);
    deleteAgency((await params).id);
    return { ok: true };
  });
}
