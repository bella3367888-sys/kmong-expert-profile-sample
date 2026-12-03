import { testClaudeKey } from "@/lib/claude";
import { requireAdmin } from "@/lib/auth";
import { handle, BadRequestError } from "@/lib/errors";
import { listInbox } from "@/lib/mail";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const admin = requireAdmin(req);
    const { target } = (await req.json()) as { target?: string };
    if (target === "mail") {
      const items = await listInbox(admin.id, 1);
      return { ok: true, message: `네이버 메일 연결 성공 (최근 1일 보도자료 후보 ${items.length}건)` };
    }
    if (target === "anthropic") {
      await testClaudeKey();
      return { ok: true, message: "Claude API 키 확인 완료" };
    }
    throw new BadRequestError("확인할 대상이 올바르지 않습니다.");
  });
}
