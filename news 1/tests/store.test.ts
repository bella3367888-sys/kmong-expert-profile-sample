import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { Article } from "@/lib/types";

const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "t.db");
process.env.NW_DB_PATH = dbPath;
const store = await import("@/lib/store");

const article: Article = {
  id: "art1", userId: "u1", kind: "press", agencyId: null, title: "수협 위판액", createdAt: "2026-12-02T09:00:00.000Z",
  length: "normal", sources: [], photos: [], draft: null,
};

describe("store", () => {
  beforeEach(() => store.resetForTests());

  it("기사를 저장하고 다시 읽는다", () => {
    store.saveArticle("u1", article);
    expect(store.getArticle("u1", "art1")).toEqual(article);
    expect(store.listArticles("u1")[0]).toEqual({ id: "art1", kind: "press", title: "수협 위판액", createdAt: article.createdAt });
  });

  it("기사를 지운다", () => {
    store.saveArticle("u1", article);
    store.deleteArticle("u1", "art1");
    expect(store.getArticle("u1", "art1")).toBeNull();
  });

  it("다른 사용자의 기사는 보이지 않고 지울 수도 없다", () => {
    store.saveArticle("u1", article);
    expect(store.getArticle("u2", "art1")).toBeNull();
    expect(store.listArticles("u2")).toEqual([]);
    store.deleteArticle("u2", "art1");
    expect(store.getArticle("u1", "art1")).not.toBeNull();
  });

  it("다른 사용자가 같은 id로 저장해도 남의 기사를 덮어쓰지 못한다", () => {
    store.saveArticle("u1", article);
    expect(() => store.saveArticle("u2", { ...article, userId: "u2", title: "가로채기" })).toThrow();
    expect(store.getArticle("u1", "art1")?.title).toBe("수협 위판액");
  });

  it("처음 실행하면 기본 출입처 목록이 들어 있다", () => {
    const names = store.listAgencies().map((a) => a.name);
    expect(names.length).toBeGreaterThanOrEqual(10);
    expect(names).toContain("목포소방서");
  });

  it("출입처를 추가하고 지운다", () => {
    store.saveAgency({ id: "x", name: "테스트기관", category: "기타", senders: ["@t.kr"], aliases: [] });
    expect(store.listAgencies().find((a) => a.id === "x")?.senders).toEqual(["@t.kr"]);
    store.deleteAgency("x");
    expect(store.listAgencies().find((a) => a.id === "x")).toBeUndefined();
  });

  it("처리한 메일을 기록한다", () => {
    store.markMailProcessed("u1", 42, "a.hwp", "art1");
    expect(store.processedMap("u1")["42:a.hwp"]).toBe("art1");
    expect(store.processedMap("u2")["42:a.hwp"]).toBeUndefined();
  });

  it("v1 DB를 열면 user_id 열이 생기고 기존 행은 legacy", async () => {
    const Database = (await import("better-sqlite3")).default;
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "v1.db");
    const old = new Database(file);
    old.exec(`CREATE TABLE articles (id TEXT PRIMARY KEY, kind TEXT, title TEXT, created_at TEXT, json TEXT);
      CREATE TABLE agencies (id TEXT PRIMARY KEY, json TEXT);
      CREATE TABLE processed_mail (key TEXT PRIMARY KEY, article_id TEXT);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
      INSERT INTO articles VALUES ('o1','press','옛 기사','2026-12-01','{"id":"o1","kind":"press","title":"옛 기사"}');`);
    old.close();
    const { openDb } = await import("@/lib/db");
    const db = openDb(file);
    const cols = (db.prepare("PRAGMA table_info(articles)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).toContain("user_id");
    expect((db.prepare("SELECT user_id FROM articles WHERE id='o1'").get() as { user_id: string }).user_id).toBe("legacy");
    expect((db.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as { value: string }).value).toBe("2");
    db.close();
  });
});
