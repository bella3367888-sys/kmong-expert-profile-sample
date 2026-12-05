import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { getConfig } from "./config";
import { getDb } from "./db";
import { BadRequestError } from "./httpErrors";
import { getUser, updateUser } from "./users";

const API = "https://api.tosspayments.com/v1";
const GRACE_MS = 3 * 86400_000;

/** 토스 정기결제 키가 모두 있을 때만 결제를 켠다. */
export function billingEnabled(): boolean {
  return Boolean(process.env.TOSS_CLIENT_KEY && process.env.TOSS_SECRET_KEY && process.env.BILLING_ENC_KEY);
}

function auth(): string {
  return "Basic " + Buffer.from(`${process.env.TOSS_SECRET_KEY}:`).toString("base64");
}

function encKey(): Buffer {
  const secret = process.env.BILLING_ENC_KEY;
  if (!secret) throw new Error("BILLING_ENC_KEY가 필요해요 (빌링키 암호화)");
  return createHash("sha256").update(`billing:${secret}`).digest();
}

/** AES-256-GCM. 형식: iv.tag.data (base64url) */
function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

function decrypt(enc: string): string {
  const [iv, tag, data] = enc.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

function addMonth(d: Date): Date {
  const n = new Date(d);
  n.setUTCMonth(n.getUTCMonth() + 1);
  return n;
}

type Row = { user_id: string; customer_key: string; billing_key_enc: string | null; amount: number; next_charge_at: string | null; status: string; failed_since: string | null };

function row(userId: string): Row | undefined {
  return getDb().prepare("SELECT * FROM billing WHERE user_id = ?").get(userId) as Row | undefined;
}

/** 카드 등록 화면에 넘길 값. 사용자마다 고객 키를 하나 만든다. */
export function startBilling(userId: string): { clientKey: string; customerKey: string; amount: number; successUrl: string; failUrl: string } {
  const amount = getConfig().price_krw;
  if (!billingEnabled() || amount <= 0) throw new BadRequestError("결제가 아직 준비되지 않았어요. 운영자에게 문의해 주세요.");
  let r = row(userId);
  if (!r) {
    getDb().prepare("INSERT INTO billing (user_id, customer_key, amount, status) VALUES (?, ?, ?, 'none')").run(userId, randomUUID().replace(/-/g, ""), amount);
    r = row(userId)!;
  }
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  return { clientKey: process.env.TOSS_CLIENT_KEY!, customerKey: r.customer_key, amount, successUrl: `${base}/plans/success`, failUrl: `${base}/plans?fail=1` };
}

async function charge(r: Row, billingKey: string, f: typeof fetch): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await f(`${API}/billing/${encodeURIComponent(billingKey)}`, {
    method: "POST",
    headers: { authorization: auth(), "content-type": "application/json" },
    body: JSON.stringify({ customerKey: r.customer_key, amount: r.amount, orderId: `nw-${randomUUID()}`, orderName: "기사 작성 도우미 월 이용료" }),
  });
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  return { ok: false, error: body.message ?? `HTTP ${res.status}` };
}

/** 카드 등록이 끝나 돌아오면: 빌링키 발급 → 첫 결제 → 유료. */
export async function issueBillingKey(userId: string, authKey: string, customerKey: string, f: typeof fetch = fetch): Promise<void> {
  const r = row(userId);
  if (!r || r.customer_key !== customerKey) throw new BadRequestError("결제 정보가 맞지 않아요. 처음부터 다시 시도해 주세요.");
  const res = await f(`${API}/billing/authorizations/issue`, {
    method: "POST",
    headers: { authorization: auth(), "content-type": "application/json" },
    body: JSON.stringify({ authKey, customerKey }),
  });
  const body = (await res.json().catch(() => ({}))) as { billingKey?: string; message?: string };
  if (!res.ok || !body.billingKey) throw new BadRequestError(`카드 등록에 실패했어요: ${body.message ?? res.status}`);
  const amount = getConfig().price_krw;
  const current = { ...r, amount };
  const first = await charge(current, body.billingKey, f);
  if (!first.ok) throw new BadRequestError(`첫 결제에 실패했어요: ${first.error}`);
  getDb()
    .prepare("UPDATE billing SET billing_key_enc = ?, amount = ?, next_charge_at = ?, status = 'active', failed_since = NULL, last_error = NULL WHERE user_id = ?")
    .run(encrypt(body.billingKey), amount, addMonth(new Date()).toISOString(), userId);
  updateUser(userId, { plan: "paid" });
}

/** 다음 결제를 멈춘다. 이미 낸 기간이 끝나면 무료로 바뀐다. */
export function cancelBilling(userId: string): void {
  const r = row(userId);
  if (!r || r.status === "none") throw new BadRequestError("등록된 정기결제가 없어요.");
  getDb().prepare("UPDATE billing SET status = 'canceled' WHERE user_id = ?").run(userId);
}

export function billingStatus(userId: string): { status: string; nextChargeAt: string | null; amount: number } | null {
  const r = row(userId);
  return r ? { status: r.status, nextChargeAt: r.next_charge_at, amount: r.amount } : null;
}

/** 매일 한 번: 결제일이 된 회원을 청구한다. 실패가 3일 넘게 이어지면 무료로 바꾼다. */
export async function chargeDue(now: Date, f: typeof fetch = fetch): Promise<void> {
  if (!billingEnabled()) return;
  const due = getDb()
    .prepare("SELECT * FROM billing WHERE status IN ('active', 'failed', 'canceled') AND next_charge_at IS NOT NULL AND next_charge_at <= ?")
    .all(now.toISOString()) as Row[];
  for (const r of due) {
    if (r.status === "canceled") {
      getDb().prepare("UPDATE billing SET status = 'ended', next_charge_at = NULL WHERE user_id = ?").run(r.user_id);
      if (getUser(r.user_id)) updateUser(r.user_id, { plan: "free" });
      continue;
    }
    if (!r.billing_key_enc) continue;
    let res: { ok: true } | { ok: false; error: string };
    try {
      res = await charge(r, decrypt(r.billing_key_enc), f);
    } catch (e) {
      res = { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (res.ok) {
      getDb()
        .prepare("UPDATE billing SET status = 'active', failed_since = NULL, last_error = NULL, next_charge_at = ? WHERE user_id = ?")
        .run(addMonth(new Date(r.next_charge_at!)).toISOString(), r.user_id);
      continue;
    }
    const failedSince = r.failed_since ?? now.toISOString();
    getDb().prepare("UPDATE billing SET status = 'failed', failed_since = ?, last_error = ? WHERE user_id = ?").run(failedSince, res.error.slice(0, 300), r.user_id);
    if (now.getTime() - new Date(failedSince).getTime() > GRACE_MS) {
      getDb().prepare("UPDATE billing SET status = 'ended', next_charge_at = NULL WHERE user_id = ?").run(r.user_id);
      if (getUser(r.user_id)) updateUser(r.user_id, { plan: "free" });
    }
  }
}
