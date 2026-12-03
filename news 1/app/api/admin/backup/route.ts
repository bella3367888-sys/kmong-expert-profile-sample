import fs from "node:fs";
import path from "node:path";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { dataDir } from "@/lib/paths";

export const runtime = "nodejs";

/** deploy/backup.sh가 남기는 상태 파일을 읽는다. */
export async function GET(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dataDir(), "backup-status.json"), "utf8")) as { lastOkAt?: string; lastError?: string };
      return { lastOkAt: s.lastOkAt ?? null, lastError: s.lastError ?? null };
    } catch {
      return { lastOkAt: null, lastError: null };
    }
  });
}
