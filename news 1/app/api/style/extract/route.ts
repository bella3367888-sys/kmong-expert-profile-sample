import { requireUser } from "@/lib/auth";
import { extractText } from "@/lib/docText";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

/** 예전 기사 파일(한글·PDF·워드·텍스트)에서 글을 뽑아 돌려준다. 저장은 하지 않는다. */
export async function POST(req: Request) {
  return handle(async () => {
    requireUser(req);
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string").slice(0, 20);
    const out: ({ fileName: string; text: string } | { fileName: string; error: string })[] = [];
    for (const f of files) {
      const data = Buffer.from(await f.arrayBuffer());
      if (/\.txt$/i.test(f.name)) {
        out.push({ fileName: f.name, text: data.toString("utf8").trim() });
        continue;
      }
      const r = await extractText(f.name, data);
      out.push("error" in r ? { fileName: f.name, error: r.error } : { fileName: f.name, text: r.text.trim() });
    }
    return out;
  });
}
