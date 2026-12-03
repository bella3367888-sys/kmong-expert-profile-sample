import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { publicUser } from "@/lib/publicUser";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req, { allowPending: true });
    return { user: publicUser(user) };
  });
}
