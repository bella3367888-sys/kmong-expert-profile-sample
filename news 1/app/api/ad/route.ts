import { AD_LABELS, type AdLabel } from "@/lib/adDraft";
import { requireUser } from "@/lib/auth";
import { createAd } from "@/lib/createFromPress";
import { BadRequestError, handle } from "@/lib/errors";
import { QuotaError } from "@/lib/httpErrors";
import type { Length } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const LENGTHS: Length[] = ["short", "normal", "long"];

export async function POST(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    if (user.plan !== "paid") throw new QuotaError("유료 기능이에요. 요금 안내에서 유료로 바꾸면 쓸 수 있어요.");
    const form = await req.formData();
    const label = String(form.get("label") ?? "");
    if (!(AD_LABELS as readonly string[]).includes(label)) throw new BadRequestError("표시 문구를 [광고], [기획], [AD] 중에서 골라 주세요.");
    const length = String(form.get("length") ?? "normal") as Length;
    const files = await Promise.all(
      form.getAll("files").filter((f): f is File => typeof f !== "string").map(async (f) => ({ fileName: f.name, data: Buffer.from(await f.arrayBuffer()) })),
    );
    return createAd(user.id, files, String(form.get("pasted") ?? ""), {
      label: label as AdLabel,
      memo: String(form.get("memo") ?? ""),
      medical: form.get("medical") === "1",
      length: LENGTHS.includes(length) ? length : "normal",
    });
  });
}
