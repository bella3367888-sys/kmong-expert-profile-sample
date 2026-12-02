import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  const file = process.env.NW_DB_PATH ?? path.join(process.cwd(), "data", "app.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS articles (id TEXT PRIMARY KEY, kind TEXT, title TEXT, created_at TEXT, json TEXT);
    CREATE TABLE IF NOT EXISTS agencies (id TEXT PRIMARY KEY, json TEXT);
    CREATE TABLE IF NOT EXISTS processed_mail (key TEXT PRIMARY KEY, article_id TEXT);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
  `);
  return db;
}
