import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { draftToDocx } from "@/lib/exportDocx";
import { draftToText, exportFileName } from "@/lib/exportText";
import { getArticle } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = requireUser(req);
    const a = getArticle(user.id, (await params).id);
    if (!a?.draft) throw new NotFoundError("기사를 찾을 수 없습니다");
    const q = new URL(req.url).searchParams;
    const format = q.get("format") === "txt" ? "txt" : "docx";
    const name = encodeURIComponent(exportFileName(a, format));
    if (format === "txt") {
      return new Response(draftToText(a, { withMarks: q.get("marks") === "1", byline: user.name }), {
        headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename*=UTF-8''${name}` },
      });
    }
    return new Response(new Uint8Array(await draftToDocx(a, user.name)), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "content-disposition": `attachment; filename*=UTF-8''${name}`,
      },
    });
  });
}
