import { getDb } from "./db";

export interface PlanConfig {
  free_daily_press: number;
  paid_monthly_press: number;
  paid_monthly_ad: number;
  paid_monthly_critique: number;
  style_trials: number;
  monthly_cost_cap_usd: number;
  price_krw: number;
  price_text: string;
  contact_text: string;
}

export const CONFIG_DEFAULTS: PlanConfig = {
  free_daily_press: 5,
  paid_monthly_press: 300,
  paid_monthly_ad: 60,
  paid_monthly_critique: 30,
  style_trials: 3,
  monthly_cost_cap_usd: 200,
  price_krw: 0,
  price_text: "월 이용료는 운영자에게 문의하세요",
  contact_text: "",
};

const NUMBER_KEYS = ["free_daily_press", "paid_monthly_press", "paid_monthly_ad", "paid_monthly_critique", "style_trials", "monthly_cost_cap_usd", "price_krw"] as const;
const TEXT_KEYS = ["price_text", "contact_text"] as const;

export function getConfig(): PlanConfig {
  const rows = getDb().prepare("SELECT key, value FROM config").all() as { key: string; value: string }[];
  const cfg: PlanConfig = { ...CONFIG_DEFAULTS };
  for (const { key, value } of rows) {
    if ((NUMBER_KEYS as readonly string[]).includes(key)) (cfg as unknown as Record<string, number>)[key] = Number(value);
    else if ((TEXT_KEYS as readonly string[]).includes(key)) (cfg as unknown as Record<string, string>)[key] = value;
  }
  return cfg;
}

/** 알 수 없는 키·음수·숫자가 아닌 값은 무시한다. */
export function setConfig(patch: Partial<PlanConfig>): PlanConfig {
  const ins = getDb().prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)");
  for (const k of NUMBER_KEYS) {
    const v = patch[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) ins.run(k, String(k === "monthly_cost_cap_usd" ? v : Math.round(v)));
  }
  for (const k of TEXT_KEYS) {
    const v = patch[k];
    if (typeof v === "string") ins.run(k, v.trim().slice(0, 500));
  }
  return getConfig();
}
