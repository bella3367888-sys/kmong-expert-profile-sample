import { getDb } from "./db";
import { DEFAULT_AGENCIES } from "./defaultAgencies";
import type { Agency, Article, ArticleKind } from "./types";

function ensureSeed() {
  const db = getDb();
  const seeded = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get();
  if (seeded) return;
  const ins = db.prepare("INSERT OR REPLACE INTO agencies (id, json) VALUES (?, ?)");
  db.transaction(() => {
    for (const a of DEFAULT_AGENCIES) ins.run(a.id, JSON.stringify(a));
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', '1')").run();
  })();
}

export function saveArticle(userId: string, a: Article): void {
  const db = getDb();
  const owner = db.prepare("SELECT user_id FROM articles WHERE id = ?").get(a.id) as { user_id: string } | undefined;
  if (owner && owner.user_id !== userId) throw new Error("다른 사용자의 기사 id입니다");
  db.prepare("INSERT OR REPLACE INTO articles (id, user_id, kind, title, created_at, json) VALUES (?, ?, ?, ?, ?, ?)")
    .run(a.id, userId, a.kind, a.title, a.createdAt, JSON.stringify({ ...a, userId }));
}

export function getArticle(userId: string, id: string): Article | null {
  const row = getDb().prepare("SELECT json FROM articles WHERE id = ? AND user_id = ?").get(id, userId) as { json: string } | undefined;
  return row ? (JSON.parse(row.json) as Article) : null;
}

export type ArticleRow = { id: string; kind: ArticleKind; title: string; createdAt: string };

export function listArticles(userId: string): ArticleRow[] {
  return getDb()
    .prepare("SELECT id, kind, title, created_at AS createdAt FROM articles WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as ArticleRow[];
}

export function deleteArticle(userId: string, id: string): void {
  getDb().prepare("DELETE FROM articles WHERE id = ? AND user_id = ?").run(id, userId);
}

export function listAgencies(): Agency[] {
  ensureSeed();
  const rows = getDb().prepare("SELECT json FROM agencies").all() as { json: string }[];
  return rows.map((r) => JSON.parse(r.json) as Agency).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export function saveAgency(a: Agency): void {
  ensureSeed();
  getDb().prepare("INSERT OR REPLACE INTO agencies (id, json) VALUES (?, ?)").run(a.id, JSON.stringify(a));
}

export function deleteAgency(id: string): void {
  ensureSeed();
  getDb().prepare("DELETE FROM agencies WHERE id = ?").run(id);
}

export function markMailProcessed(userId: string, uid: number, attachment: string, articleId: string): void {
  getDb()
    .prepare("INSERT OR REPLACE INTO processed_mail (key, article_id) VALUES (?, ?)")
    .run(`${userId}:${uid}:${attachment}`, articleId);
}

/** 사용자의 처리 기록. 키는 `${uid}:${attachment}`. */
export function processedMap(userId: string): Record<string, string> {
  const prefix = `${userId}:`;
  const rows = getDb()
    .prepare("SELECT key, article_id FROM processed_mail WHERE substr(key, 1, ?) = ?")
    .all(prefix.length, prefix) as { key: string; article_id: string }[];
  return Object.fromEntries(rows.map((r) => [r.key.slice(prefix.length), r.article_id]));
}

/** 테스트 전용: 모든 테이블 비우기 */
export function resetForTests(): void {
  const db = getDb();
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
    .map((t) => t.name)
    .filter((n) => n !== "meta");
  db.transaction(() => {
    for (const t of tables) db.exec(`DELETE FROM ${t}`);
    db.exec("DELETE FROM meta WHERE key <> 'schema_version'");
  })();
}
