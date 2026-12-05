import fs from "node:fs";
import path from "node:path";
import { requireUser } from "@/lib/auth";
import { handle, NotFoundError } from "@/lib/errors";
import { dataDir } from "@/lib/paths";
import { deleteArticle, getArticle, saveArticle } from "@/lib/store";
import type { Article, Draft } from "@/lib/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

function must(userId: string, id: string): Article {
  const a = getArticle(userId, id);
  if (!a) throw new NotFoundError("기사를 찾을 수 없습니다");
  return a;
}

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => must(requireUser(req).id, (await params).id));
}

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = requireUser(req);
    const a = must(user.id, (await params).id);
    const body = (await req.json()) as { title?: string; agencyId?: string | null; draft?: Draft };
    const next: Article = {
      ...a,
      ...(typeof body.title === "string" ? { title: body.title } : {}),
      ...(body.agencyId !== undefined ? { agencyId: body.agencyId } : {}),
      ...(body.draft ? { draft: body.draft } : {}),
    };
    saveArticle(user.id, next);
    return next;
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = requireUser(req);
    const { id } = await params;
    must(user.id, id);
    deleteArticle(user.id, id);
    fs.rmSync(path.join(dataDir(), "photos", user.id, path.basename(id)), { recursive: true, force: true });
    return { ok: true };
  });
}
