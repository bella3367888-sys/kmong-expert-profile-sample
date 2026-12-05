import { getDb } from "../db";
import { savePressItem } from "../press/pressStore";
import { attachmentKind } from "../pressFilter";
import { normalizeUrl, parseDetail, parseList } from "./adapter";
import https from "node:https";
import { AGENCY_SOURCES, type AgencySource } from "./agencies";

type Fetcher = typeof fetch;

// 헤더에는 한글 등 Latin-1 밖의 글자를 쓰면 fetch가 요청 전에 실패한다.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 NewsHelper/1.0";
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 10;

function charsetOf(contentType: string | null, head: string): string {
  const m = (contentType ?? "").match(/charset=([\w-]+)/i) ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i);
  const cs = (m?.[1] ?? "utf-8").toLowerCase();
  return cs === "ks_c_5601-1987" || cs === "euc_kr" ? "euc-kr" : cs;
}

type Got = { data: Buffer; contentType: string | null };
export type InsecureGet = (url: string) => Promise<Got>;

const TLS_CODES = /CERT|UNABLE_TO_VERIFY|SELF_SIGNED|UNABLE_TO_GET_ISSUER|ERR_TLS/;
function isTlsError(e: unknown): boolean {
  const c = (e as { cause?: { code?: string; message?: string } })?.cause;
  return Boolean(c && (TLS_CODES.test(c.code ?? "") || /certificate/i.test(c.message ?? "")));
}

/**
 * 인증서 설정이 불완전한 관공서 사이트용: 인증서 검사를 끄고 받는다.
 * 공개 보도자료 게시판을 읽는 데에만 쓴다 (로그인·개인정보 전송 없음).
 */
export const insecureGet: InsecureGet = (url, redirects = 5 as unknown as never) =>
  new Promise((resolve, reject) => {
    const left = typeof redirects === "number" ? redirects : 5;
    const req = https.get(url, { rejectUnauthorized: false, headers: { "user-agent": UA, accept: "text/html,*/*" }, timeout: 30_000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && left > 0) {
        res.resume();
        resolve((insecureGet as (u: string, n: number) => Promise<Got>)(new URL(res.headers.location, url).toString(), left - 1));
        return;
      }
      if (!res.statusCode || res.statusCode >= 400) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ data: Buffer.concat(chunks), contentType: (res.headers["content-type"] as string) ?? null }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("시간 초과")));
    req.on("error", reject);
  });

let insecure: InsecureGet = insecureGet;

async function fetchBytes(f: Fetcher, url: string): Promise<Got> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await f(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") };
    } catch (e) {
      last = e;
      if (isTlsError(e)) return insecure(url);
      if (i < 2) await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

async function fetchHtml(f: Fetcher, url: string): Promise<string> {
  const { data, contentType } = await fetchBytes(f, url);
  const head = data.subarray(0, 2048).toString("latin1");
  try {
    return new TextDecoder(charsetOf(contentType, head)).decode(data);
  } catch {
    return data.toString("utf8");
  }
}

export interface CrawlOptions {
  maxItems?: number;
  maxAgeDays?: number;
  now?: Date;
  /** 테스트용: 인증서 오류 때 쓰는 받기 함수 */
  insecureGet?: InsecureGet;
}

function exists(key: string): boolean {
  return Boolean(getDb().prepare("SELECT 1 FROM press_items WHERE dedupe_key = ?").get(key));
}

/** 한 기관 게시판의 새 글을 저장한다. */
export async function crawlOne(src: AgencySource, f: Fetcher = fetch, opts: CrawlOptions = {}): Promise<{ added: number }> {
  insecure = opts.insecureGet ?? insecureGet;
  const now = opts.now ?? new Date();
  const minDate = new Date(now.getTime() - (opts.maxAgeDays ?? 7) * 86400_000).toISOString().slice(0, 10);
  const parsed: ReturnType<typeof parseList> = [];
  const boardErrors: string[] = [];
  for (const url of [src.listUrl, ...(src.extraUrls ?? [])]) {
    try {
      parsed.push(...parseList(src, await fetchHtml(f, url), url));
    } catch (e) {
      boardErrors.push(e instanceof Error ? `${e.message}${e.cause instanceof Error ? ` (${e.cause.message})` : ""}` : String(e));
    }
  }
  if (!parsed.length) {
    if (boardErrors.length) throw new Error(boardErrors[0]);
    throw new Error("게시판에서 글을 하나도 찾지 못했어요 (게시판 구조나 주소가 바뀐 것 같아요)");
  }
  const inc = src.includeTitle ? new RegExp(src.includeTitle) : null;
  const exc = src.excludeTitle ? new RegExp(src.excludeTitle) : null;
  const list = parsed
    .filter((it) => (!inc || inc.test(it.title)) && (!exc || !exc.test(it.title)))
    .filter((it) => !it.date || it.date >= minDate)
    .slice(0, opts.maxItems ?? 10);
  let added = 0;
  for (const it of list) {
    const key = `web:${src.code}:${normalizeUrl(it.url)}`;
    if (exists(key)) continue;
    let detail;
    try {
      detail = parseDetail(src, await fetchHtml(f, it.url), it.url);
    } catch {
      continue; // 지워졌거나 열리지 않는 글 하나 때문에 나머지를 놓치지 않는다.
    }
    const files: { name: string; data: Buffer }[] = [];
    for (const file of detail.files.filter((x) => attachmentKind(x.name) !== "other").slice(0, MAX_FILES)) {
      try {
        const { data } = await fetchBytes(f, file.url);
        if (data.length <= MAX_FILE_BYTES) files.push({ name: file.name, data });
      } catch {
        // 첨부 하나를 못 받아도 글은 저장한다.
      }
    }
    const id = savePressItem({
      origin: "web", userId: null, agencyCode: src.code, region: src.region, title: detail.title || it.title, url: it.url, from: src.name,
      postedAt: it.date ? new Date(`${it.date}T09:00:00+09:00`).toISOString() : null, bodyText: detail.text, files, dedupeKey: key,
    });
    if (id) added++;
  }
  return { added };
}

type StateRow = { code: string; enabled: number | null; last_ok_at: string | null; last_error: string | null; fail_since: string | null };

function state(code: string): StateRow | undefined {
  return getDb().prepare("SELECT * FROM crawl_state WHERE code = ?").get(code) as StateRow | undefined;
}

function isEnabled(src: AgencySource): boolean {
  const s = state(src.code);
  return s?.enabled == null ? src.enabledByDefault : s.enabled === 1;
}

export function setCrawlEnabled(code: string, enabled: boolean): void {
  getDb()
    .prepare("INSERT INTO crawl_state (code, enabled) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET enabled = excluded.enabled")
    .run(code, enabled ? 1 : 0);
}

function recordOk(code: string): void {
  getDb()
    .prepare("INSERT INTO crawl_state (code, last_ok_at, last_error, fail_since) VALUES (?, ?, NULL, NULL) ON CONFLICT(code) DO UPDATE SET last_ok_at = excluded.last_ok_at, last_error = NULL, fail_since = NULL")
    .run(code, new Date().toISOString());
}

function recordFail(code: string, error: string): void {
  const now = new Date().toISOString();
  getDb()
    .prepare("INSERT INTO crawl_state (code, last_error, fail_since) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET last_error = excluded.last_error, fail_since = COALESCE(crawl_state.fail_since, excluded.fail_since)")
    .run(code, error.slice(0, 300), now);
}

let running = false;

/** 켜진 기관을 차례로 수집한다. 한 기관의 실패는 다른 기관에 영향을 주지 않는다. */
export async function crawlAll(
  f: Fetcher = fetch,
  opts: CrawlOptions & { codes?: string[]; delayMs?: number } = {},
): Promise<Record<string, { ok: boolean; added?: number; error?: string }>> {
  if (running) return {};
  running = true;
  const out: Record<string, { ok: boolean; added?: number; error?: string }> = {};
  try {
    const targets = AGENCY_SOURCES.filter((s) => (!opts.codes || opts.codes.includes(s.code)) && isEnabled(s));
    for (const src of targets) {
      try {
        const r = await crawlOne(src, f, opts);
        recordOk(src.code);
        out[src.code] = { ok: true, added: r.added };
      } catch (e) {
        const msg = e instanceof Error ? `${e.message}${e.cause instanceof Error ? ` (${e.cause.message})` : ""}` : String(e);
        recordFail(src.code, msg);
        out[src.code] = { ok: false, error: msg };
      }
      if (opts.delayMs ?? 1000) await new Promise((r) => setTimeout(r, opts.delayMs ?? 1000));
    }
  } finally {
    running = false;
  }
  return out;
}

export interface CrawlStatus {
  code: string;
  name: string;
  region: string;
  verified: boolean;
  enabled: boolean;
  note: string | null;
  listUrl: string;
  lastOkAt: string | null;
  lastError: string | null;
  failSince: string | null;
}

export function crawlStatus(): CrawlStatus[] {
  return AGENCY_SOURCES.map((s) => {
    const st = state(s.code);
    return {
      code: s.code, name: s.name, region: s.region, verified: s.verified, enabled: isEnabled(s), note: s.note ?? null, listUrl: s.listUrl,
      lastOkAt: st?.last_ok_at ?? null, lastError: st?.last_error ?? null, failSince: st?.fail_since ?? null,
    };
  });
}
