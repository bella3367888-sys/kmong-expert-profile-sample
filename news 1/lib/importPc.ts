import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { dataDir } from "./paths";
import { getArticle, saveArticle } from "./store";
import type { Article } from "./types";

/**
 * 1차 PC판 data 폴더(app.db, settings.json, photos/)의 기사와 문체 예시를 운영자 계정으로 옮긴다.
 * 원래 파일은 읽기만 한다. 이미 옮긴 기사(같은 id)는 건너뛴다.
 */
export function importPc(oldDir: string, adminId: string): { articles: number; styleSamples: number } {
  let articles = 0;
  const dbFile = path.join(oldDir, "app.db");
  if (fs.existsSync(dbFile)) {
    const old = new Database(dbFile, { readonly: true, fileMustExist: true });
    try {
      const rows = old.prepare("SELECT json FROM articles").all() as { json: string }[];
      for (const { json } of rows) {
        const a = JSON.parse(json) as Article;
        if (getArticle(adminId, a.id) || getDb().prepare("SELECT 1 FROM articles WHERE id = ?").get(a.id)) continue;
        const photos = (a.photos ?? []).map((p) => {
          const src = path.resolve(oldDir, p.path);
          const rel = path.join("photos", adminId, a.id, path.basename(p.path));
          if (src.startsWith(path.resolve(oldDir)) && fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(path.join(dataDir(), rel)), { recursive: true });
            fs.copyFileSync(src, path.join(dataDir(), rel));
          }
          return { ...p, path: rel };
        });
        saveArticle(adminId, { ...a, userId: adminId, photos });
        articles++;
      }
    } finally {
      old.close();
    }
  }
  let styleSamples = 0;
  const settingsFile = path.join(oldDir, "settings.json");
  if (fs.existsSync(settingsFile)) {
    const s = JSON.parse(fs.readFileSync(settingsFile, "utf8")) as { styleExamples?: unknown };
    const samples = Array.isArray(s.styleExamples) ? s.styleExamples.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
    if (samples.length) {
      const db = getDb();
      const cur = db.prepare("SELECT samples_json FROM style_profiles WHERE user_id = ?").get(adminId) as { samples_json: string } | undefined;
      const existing = cur ? (JSON.parse(cur.samples_json) as string[]) : [];
      const merged = [...existing, ...samples.filter((x) => !existing.includes(x))];
      styleSamples = merged.length - existing.length;
      db.prepare("INSERT INTO style_profiles (user_id, samples_json, summary_json, updated_at) VALUES (?, ?, NULL, ?) ON CONFLICT(user_id) DO UPDATE SET samples_json = excluded.samples_json, updated_at = excluded.updated_at")
        .run(adminId, JSON.stringify(merged), new Date().toISOString());
    }
  }
  return { articles, styleSamples };
}
