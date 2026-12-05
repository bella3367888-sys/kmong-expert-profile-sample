import fs from "node:fs";
import path from "node:path";
import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { dataDir } from "@/lib/paths";
import { getPressItem } from "@/lib/press/pressStore";

export const runtime = "nodejs";

const MIME: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif" };

export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  return handle(async () => {
    const user = requireUser(req);
    const { id, n } = await params;
    const f = getPressItem(user.id, id)?.files[Number(n)];
    if (!f) throw new NotFoundError("파일을 찾을 수 없어요");
    const file = path.resolve(dataDir(), f.path);
    if (!file.startsWith(path.resolve(dataDir())) || !fs.existsSync(file)) throw new NotFoundError("파일을 찾을 수 없어요");
    const ext = f.name.toLowerCase().split(".").pop() ?? "";
    return new Response(fs.readFileSync(file), {
      headers: { "content-type": MIME[ext] ?? "application/octet-stream", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}` },
    });
  });
}
