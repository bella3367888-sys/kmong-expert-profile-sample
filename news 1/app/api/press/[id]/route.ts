import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { getPressItem } from "@/lib/press/pressStore";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = requireUser(req);
    const item = getPressItem(user.id, (await params).id);
    if (!item) throw new NotFoundError("보도자료를 찾을 수 없어요");
    return { ...item, userId: undefined, files: item.files.map((f, index) => ({ index, name: f.name, kind: f.kind, size: f.size })) };
  });
}
