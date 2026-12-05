import { requireAdmin, requireUser } from "@/lib/auth";
import { createFromMail, createFromPressItem, createFromUpload } from "@/lib/createFromPress";
import { BadRequestError, handle } from "@/lib/errors";
import { listArticles } from "@/lib/store";
import type { Length } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const LENGTHS: Length[] = ["short", "normal", "long"];
const toLength = (v: unknown): Length => (LENGTHS.includes(v as Length) ? (v as Length) : "normal");

export async function GET(req: Request) {
  return handle(async () => listArticles(requireUser(req).id));
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const files = await Promise.all(
        form.getAll("files").filter((f): f is File => typeof f !== "string").map(async (f) => ({ fileName: f.name, data: Buffer.from(await f.arrayBuffer()) })),
      );
      const agencyId = String(form.get("agencyId") ?? "") || null;
      return createFromUpload(user.id, files, String(form.get("pasted") ?? ""), toLength(form.get("length")), agencyId);
    }
    const body = (await req.json()) as { from?: string; uid?: number; attachment?: string; length?: string; agencyId?: string | null; pressId?: string };
    if (body.from === "press") {
      if (typeof body.pressId !== "string" || !body.pressId) throw new BadRequestError("요청이 올바르지 않습니다.");
      return createFromPressItem(user.id, body.pressId, toLength(body.length));
    }
    if (body.from !== "mail" || typeof body.uid !== "number" || !body.attachment) throw new BadRequestError("요청이 올바르지 않습니다.");
    requireAdmin(req);
    return createFromMail(user.id, body.uid, body.attachment, toLength(body.length), body.agencyId ?? null);
  });
}
