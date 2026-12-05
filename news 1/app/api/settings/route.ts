import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { publicSettings, saveSettings } from "@/lib/settings";
import type { Settings } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    return publicSettings();
  });
}

const STRING_KEYS = ["mailAddress", "mailPassword", "naverClientId", "naverClientSecret", "anthropicApiKey", "byline"] as const;

export async function PUT(req: Request) {
  return handle(async () => {
    requireAdmin(req);
    const body = (await req.json()) as Partial<Settings>;
    const patch: Partial<Settings> = {};
    for (const k of STRING_KEYS) if (typeof body[k] === "string") patch[k] = (body[k] as string).trim();
    if (Array.isArray(body.styleExamples)) patch.styleExamples = body.styleExamples.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim());
    if (typeof body.inboxDays === "number") patch.inboxDays = Math.round(body.inboxDays);
    saveSettings(patch);
    return publicSettings();
  });
}
