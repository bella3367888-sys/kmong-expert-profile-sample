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

export function saveArticle(a: Article): void {
  getDb()
    .prepare("INSERT OR REPLACE INTO articles (id, kind, title, created_at, json) VALUES (?, ?, ?, ?, ?)")
    .run(a.id, a.kind, a.title, a.createdAt, JSON.stringify(a));
}

export function getArticle(id: string): Article | null {
  const row = getDb().prepare("SELECT json FROM articles WHERE id = ?").get(id) as { json: string } | undefined;
  return row ? (JSON.parse(row.json) as Article) : null;
}

export function listArticles(): { id: string; kind: ArticleKind; title: string; createdAt: string }[] {
  return getDb()
    .prepare("SELECT id, kind, title, created_at AS createdAt FROM articles ORDER BY created_at DESC")
    .all() as { id: string; kind: ArticleKind; title: string; createdAt: string }[];
}

export function deleteArticle(id: string): void {
  getDb().prepare("DELETE FROM articles WHERE id = ?").run(id);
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

export function markMailProcessed(uid: number, attachment: string, articleId: string): void {
  getDb()
    .prepare("INSERT OR REPLACE INTO processed_mail (key, article_id) VALUES (?, ?)")
    .run(`${uid}:${attachment}`, articleId);
}

export function processedMap(): Record<string, string> {
  const rows = getDb().prepare("SELECT key, article_id FROM processed_mail").all() as { key: string; article_id: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.article_id]));
}

/** 테스트 전용: 모든 테이블 비우기 */
export function resetForTests(): void {
  getDb().exec("DELETE FROM articles; DELETE FROM agencies; DELETE FROM processed_mail; DELETE FROM meta;");
}
