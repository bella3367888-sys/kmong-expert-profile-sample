import fs from "node:fs";
import path from "node:path";
import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { dataDir } from "@/lib/paths";
import { getArticle } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  return handle(async () => {
    const { id, photoId } = await params;
    const photo = getArticle(requireUser(req).id, id)?.photos.find((p) => p.id === photoId);
    if (!photo) throw new NotFoundError("사진을 찾을 수 없습니다");
    const file = path.resolve(dataDir(), photo.path);
    if (!file.startsWith(path.resolve(dataDir())) || !fs.existsSync(file)) throw new NotFoundError("사진을 찾을 수 없습니다");
    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(fs.readFileSync(file), {
      headers: {
        "content-type": photo.mime,
        ...(download ? { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(photo.fileName)}` } : {}),
      },
    });
  });
}
