import { ClaudeError } from "./claude";
import { ExtractError } from "./createFromPress";
import { MailAuthError } from "./mail";

export class NotFoundError extends Error {
  constructor() {
    super("기사를 찾을 수 없습니다");
  }
}

export class BadRequestError extends Error {}

export function toResponse(e: unknown): Response {
  if (e instanceof MailAuthError) return Response.json({ error: e.message }, { status: 400 });
  if (e instanceof BadRequestError) return Response.json({ error: e.message }, { status: 400 });
  if (e instanceof ClaudeError) {
    const status = e.kind === "key" ? 400 : e.kind === "refusal" ? 422 : 502;
    return Response.json({ error: e.message }, { status });
  }
  if (e instanceof ExtractError) return Response.json({ error: e.message }, { status: 422 });
  if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 });
  console.error("[news-writer]", e instanceof Error ? `${e.name}: ${e.message}` : e);
  return Response.json({ error: "처리 중 오류가 발생했습니다." }, { status: 500 });
}

export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const out = await fn();
    return out instanceof Response ? out : Response.json(out ?? { ok: true });
  } catch (e) {
    return toResponse(e);
  }
}
