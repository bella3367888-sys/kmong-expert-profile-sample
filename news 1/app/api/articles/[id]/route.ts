import fs from "node:fs";
import path from "node:path";
import { handle, NotFoundError } from "@/lib/errors";
import { dataDir } from "@/lib/paths";
import { deleteArticle, getArticle, saveArticle } from "@/lib/store";
import type { Article, Draft } from "@/lib/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

function must(id: string): Article {
  const a = getArticle("legacy", id);
  if (!a) throw new NotFoundError("기사를 찾을 수 없습니다");
  return a;
}

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => must((await params).id));
}

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const a = must((await params).id);
    const body = (await req.json()) as { title?: string; agencyId?: string | null; draft?: Draft };
    const next: Article = {
      ...a,
      ...(typeof body.title === "string" ? { title: body.title } : {}),
      ...(body.agencyId !== undefined ? { agencyId: body.agencyId } : {}),
      ...(body.draft ? { draft: body.draft } : {}),
    };
    saveArticle("legacy", next);
    return next;
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    deleteArticle("legacy", id);
    fs.rmSync(path.join(dataDir(), "photos", path.basename(id)), { recursive: true, force: true });
    return { ok: true };
  });
}
