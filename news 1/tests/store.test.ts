import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { Article } from "@/lib/types";

const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "t.db");
process.env.NW_DB_PATH = dbPath;
const store = await import("@/lib/store");

const article: Article = {
  id: "art1", kind: "press", agencyId: null, title: "수협 위판액", createdAt: "2026-12-02T09:00:00.000Z",
  length: "normal", sources: [], photos: [], draft: null,
};

describe("store", () => {
  beforeEach(() => store.resetForTests());

  it("기사를 저장하고 다시 읽는다", () => {
    store.saveArticle(article);
    expect(store.getArticle("art1")).toEqual(article);
    expect(store.listArticles()[0]).toEqual({ id: "art1", kind: "press", title: "수협 위판액", createdAt: article.createdAt });
  });

  it("기사를 지운다", () => {
    store.saveArticle(article);
    store.deleteArticle("art1");
    expect(store.getArticle("art1")).toBeNull();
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
    store.markMailProcessed(42, "a.hwp", "art1");
    expect(store.processedMap()["42:a.hwp"]).toBe("art1");
  });
});
