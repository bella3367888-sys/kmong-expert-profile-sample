import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../db";
import { dataDir } from "../paths";
import { attachmentKind, type AttachmentKind } from "../pressFilter";

export interface PressFile {
  name: string;
  path: string;
  kind: AttachmentKind;
  size: number;
}

export interface PressItem {
  id: string;
  origin: "web" | "mail";
  userId: string | null;
  agencyCode: string | null;
  region: string | null;
  title: string;
  url: string | null;
  from: string | null;
  postedAt: string | null;
  fetchedAt: string;
  bodyText: string;
  files: PressFile[];
}

export type PressListItem = Omit<PressItem, "bodyText" | "files" | "userId"> & {
  snippet: string;
  files: { index: number; name: string; kind: AttachmentKind }[];
  doneArticleId: string | null;
};

type Row = {
  id: string; origin: "web" | "mail"; user_id: string | null; agency_code: string | null; region: string | null; title: string;
  url: string | null; from_addr: string | null; posted_at: string | null; fetched_at: string; body_text: string; files_json: string;
};

function toItem(r: Row): PressItem {
  return {
    id: r.id, origin: r.origin, userId: r.user_id, agencyCode: r.agency_code, region: r.region, title: r.title, url: r.url,
    from: r.from_addr, postedAt: r.posted_at, fetchedAt: r.fetched_at, bodyText: r.body_text, files: JSON.parse(r.files_json) as PressFile[],
  };
}

const MAX_BODY = 20000;

/** 디스크용 이름: 금지 문자를 바꾸고, 확장자는 살린 채 180바이트 안으로 줄인다 (한글은 글자당 3바이트). */
function safeName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || "file";
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 && cleaned.length - dot <= 8 ? cleaned.slice(dot) : "";
  let stem = ext ? cleaned.slice(0, dot) : cleaned;
  while (Buffer.byteLength(stem + ext) > 180) stem = stem.slice(0, -1);
  return stem + ext;
}

export interface NewPressItem {
  origin: "web" | "mail";
  userId: string | null;
  agencyCode: string | null;
  region: string | null;
  title: string;
  url: string | null;
  from: string | null;
  postedAt: string | null;
  bodyText: string;
  files: { name: string; data: Buffer }[];
  dedupeKey: string;
}

/** 새 항목을 저장한다. 같은 dedupeKey가 있으면 아무것도 하지 않고 null. */
export function savePressItem(input: NewPressItem): string | null {
  const db = getDb();
  if (db.prepare("SELECT 1 FROM press_items WHERE dedupe_key = ?").get(input.dedupeKey)) return null;
  const id = randomUUID();
  const rel = path.join("press", id);
  const files: PressFile[] = input.files.map((f, i) => {
    const file = path.join(rel, `${i + 1}_${safeName(f.name)}`);
    fs.mkdirSync(path.join(dataDir(), rel), { recursive: true });
    fs.writeFileSync(path.join(dataDir(), file), f.data);
    return { name: f.name, path: file, kind: attachmentKind(f.name), size: f.data.length };
  });
  const res = db
    .prepare(
      `INSERT OR IGNORE INTO press_items (id, origin, user_id, agency_code, region, title, url, from_addr, posted_at, fetched_at, body_text, files_json, dedupe_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, input.origin, input.userId, input.agencyCode, input.region, input.title.trim().slice(0, 300) || "(제목 없음)", input.url, input.from,
      input.postedAt, new Date().toISOString(), input.bodyText.trim().slice(0, MAX_BODY), JSON.stringify(files), input.dedupeKey);
  if (!res.changes) {
    fs.rmSync(path.join(dataDir(), rel), { recursive: true, force: true });
    return null;
  }
  return id;
}

export function getPressItem(userId: string, id: string): PressItem | null {
  const r = getDb()
    .prepare("SELECT * FROM press_items WHERE id = ? AND (user_id IS NULL OR user_id = ?)")
    .get(id, userId) as Row | undefined;
  return r ? toItem(r) : null;
}

export interface PressFilter {
  days: number;
  regions?: string[];
  q?: string;
}

/** 공용(홈페이지) 항목과 내 메일 항목을 최신순으로. 지역 필터는 공용 항목에만 적용한다. */
export function listPress(userId: string, f: PressFilter): PressListItem[] {
  const since = new Date(Date.now() - Math.max(1, Math.min(f.days, 30)) * 86400_000).toISOString();
  const rows = getDb()
    .prepare(
      `SELECT p.*, d.article_id AS done FROM press_items p
       LEFT JOIN press_done d ON d.press_id = p.id AND d.user_id = ?
       WHERE (p.user_id IS NULL OR p.user_id = ?) AND COALESCE(p.posted_at, p.fetched_at) >= ?
       ORDER BY COALESCE(p.posted_at, p.fetched_at) DESC LIMIT 500`,
    )
    .all(userId, userId, since) as (Row & { done: string | null })[];
  const regions = f.regions?.filter(Boolean) ?? [];
  const q = f.q?.trim().toLowerCase();
  return rows
    .filter((r) => r.origin === "mail" || !regions.length || (r.region !== null && regions.includes(r.region)))
    .filter((r) => !q || r.title.toLowerCase().includes(q) || r.body_text.toLowerCase().includes(q))
    .map((r) => {
      const it = toItem(r);
      return {
        id: it.id, origin: it.origin, agencyCode: it.agencyCode, region: it.region, title: it.title, url: it.url, from: it.from,
        postedAt: it.postedAt, fetchedAt: it.fetchedAt, snippet: it.bodyText.slice(0, 160),
        files: it.files.map((x, index) => ({ index, name: x.name, kind: x.kind })), doneArticleId: r.done,
      };
    });
}

export function markPressDone(userId: string, pressId: string, articleId: string): void {
  getDb().prepare("INSERT OR REPLACE INTO press_done (user_id, press_id, article_id) VALUES (?, ?, ?)").run(userId, pressId, articleId);
}

export interface OtherMail {
  id: string;
  subject: string;
  from: string;
  receivedAt: string;
  bodyText: string;
}

export function listOtherMail(userId: string): OtherMail[] {
  return getDb()
    .prepare("SELECT id, subject, from_addr AS 'from', received_at AS receivedAt, body_text AS bodyText FROM other_mail WHERE user_id = ? ORDER BY received_at DESC LIMIT 50")
    .all(userId) as OtherMail[];
}
