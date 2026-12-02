import { parseAgency } from "@/lib/agencyInput";
import { handle } from "@/lib/errors";
import { deleteAgency, saveAgency } from "@/lib/store";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const a = parseAgency(await req.json(), (await params).id);
    saveAgency(a);
    return a;
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    deleteAgency((await params).id);
    return { ok: true };
  });
}
