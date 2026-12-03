import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

let db: Database.Database | null = null;

const V1 = `
  CREATE TABLE IF NOT EXISTS articles (id TEXT PRIMARY KEY, kind TEXT, title TEXT, created_at TEXT, json TEXT);
  CREATE TABLE IF NOT EXISTS agencies (id TEXT PRIMARY KEY, json TEXT);
  CREATE TABLE IF NOT EXISTS processed_mail (key TEXT PRIMARY KEY, article_id TEXT);
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`;

/** v2: 다중 사용자 서비스용 테이블. 각 기능이 쓰는 테이블을 한곳에서 만든다. */
const V2 = `
  ALTER TABLE articles ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';
  CREATE INDEX IF NOT EXISTS articles_user ON articles(user_id, created_at);
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, pw_hash TEXT NOT NULL, name TEXT NOT NULL, outlet TEXT NOT NULL,
    regions_json TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL, plan TEXT NOT NULL,
    inbox_token TEXT NOT NULL UNIQUE, style_trials_used INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS login_failures (email TEXT NOT NULL, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, cost_usd REAL NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reservations (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, created_at TEXT NOT NULL, state TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS press_items (
    id TEXT PRIMARY KEY, origin TEXT NOT NULL, user_id TEXT, agency_code TEXT, region TEXT, title TEXT NOT NULL,
    url TEXT, from_addr TEXT, posted_at TEXT, fetched_at TEXT NOT NULL, body_text TEXT NOT NULL, files_json TEXT NOT NULL,
    dedupe_key TEXT NOT NULL UNIQUE
  );
  CREATE INDEX IF NOT EXISTS press_items_time ON press_items(fetched_at);
  CREATE TABLE IF NOT EXISTS press_done (user_id TEXT NOT NULL, press_id TEXT NOT NULL, article_id TEXT NOT NULL, PRIMARY KEY (user_id, press_id));
  CREATE TABLE IF NOT EXISTS other_mail (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, subject TEXT NOT NULL, from_addr TEXT NOT NULL, received_at TEXT NOT NULL,
    body_text TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS style_profiles (user_id TEXT PRIMARY KEY, samples_json TEXT NOT NULL, summary_json TEXT, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS crawl_state (code TEXT PRIMARY KEY, enabled INTEGER, last_ok_at TEXT, last_error TEXT, fail_since TEXT);
  CREATE TABLE IF NOT EXISTS critique_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS billing (
    user_id TEXT PRIMARY KEY, customer_key TEXT NOT NULL, billing_key_enc TEXT, amount INTEGER NOT NULL,
    next_charge_at TEXT, status TEXT NOT NULL, failed_since TEXT, last_error TEXT
  );
`;

function migrate(d: Database.Database): void {
  d.exec(V1);
  const row = d.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined;
  const version = row ? Number(row.value) : 1;
  if (version < 2) {
    d.transaction(() => {
      d.exec(V2);
      // 처리한 메일 키에 사용자 구분을 넣는다 (기존 기록은 legacy 소유).
      d.exec("UPDATE processed_mail SET key = 'legacy:' || key WHERE key NOT LIKE '%:%:%'");
      d.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '2')").run();
    })();
  }
}

/** 지정한 파일로 DB를 열고 스키마를 최신으로 맞춘다. */
export function openDb(file: string): Database.Database {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const d = new Database(file);
  d.pragma("journal_mode = WAL");
  d.pragma("busy_timeout = 5000");
  migrate(d);
  return d;
}

export function getDb(): Database.Database {
  if (db) return db;
  db = openDb(process.env.NW_DB_PATH ?? path.join(process.cwd(), "data", "app.db"));
  return db;
}
