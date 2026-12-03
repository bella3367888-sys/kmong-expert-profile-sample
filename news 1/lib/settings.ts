import fs from "node:fs";
import path from "node:path";
import type { Settings } from "./types";

const SECRET_KEYS = ["mailPassword", "naverClientId", "naverClientSecret", "anthropicApiKey"] as const;

const DEFAULTS: Settings = {
  mailAddress: "",
  mailPassword: "",
  naverClientId: "",
  naverClientSecret: "",
  anthropicApiKey: "",
  byline: "",
  styleExamples: [],
  inboxDays: 3,
};

function file(): string {
  return process.env.NW_SETTINGS_PATH ?? path.join(process.cwd(), "data", "settings.json");
}

export function getSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), "utf8")) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(patch: Partial<Settings>): void {
  const cur = getSettings();
  const next: Settings = { ...cur, ...patch };
  for (const k of SECRET_KEYS) if (patch[k] === "") next[k] = cur[k];
  if (typeof next.inboxDays !== "number" || next.inboxDays < 1) next.inboxDays = 1;
  if (next.inboxDays > 14) next.inboxDays = 14;
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(next, null, 2), { mode: 0o600 });
}

export function maskKey(k: string): string {
  return k ? `••••${k.slice(-4)}` : "";
}

export type PublicSettings = Settings & { configured: { mail: boolean; anthropic: boolean; naver: boolean } };

export function publicSettings(): PublicSettings {
  const s = getSettings();
  const pub = { ...s } as Settings;
  for (const k of SECRET_KEYS) pub[k] = maskKey(s[k]);
  return {
    ...pub,
    configured: {
      mail: Boolean(s.mailAddress && s.mailPassword),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY || s.anthropicApiKey),
      naver: Boolean(s.naverClientId && s.naverClientSecret),
    },
  };
}
