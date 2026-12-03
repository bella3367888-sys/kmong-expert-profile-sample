import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import JSZip from "jszip";
import type { Article } from "@/lib/types";

process.env.NW_SETTINGS_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "s.json");
const { saveSettings } = await import("@/lib/settings");
const { draftToText, exportFileName } = await import("@/lib/exportText");
const { draftToDocx } = await import("@/lib/exportDocx");

const article: Article = {
  id: "a1", kind: "press", agencyId: null, title: "수협", createdAt: "2026-12-02T03:00:00.000Z", length: "normal",
  sources: [{ id: 1, label: "수협.hwp", origin: "mail", date: "2026-12-02", text: "원문", truncated: false }],
  photos: [],
  draft: {
    headline: "목포수협 위판액 1,234억", subhead: "역대 최고",
    lead: { text: "위판액이 1,234억원을 기록했다.", sourceIds: [1], status: "ok" },
    body: [
      { text: "30% 늘었다.", sourceIds: [1], status: "unsupported", note: "출처에 없는 수치: 30" },
      { text: "문의는 061-270-1234.", sourceIds: [1], status: "ok" },
    ],
    checkItems: ["증가율 확인"],
  },
};

describe("draftToText", () => {
  beforeEach(() => saveSettings({ byline: "홍길동" }));

  it("송고용은 출처 번호 없이 바이라인 포함", () => {
    const t = draftToText(article, { withMarks: false });
    expect(t).toContain("목포수협 위판액 1,234억");
    expect(t).toContain("위판액이 1,234억원을 기록했다.");
    expect(t).toContain("홍길동 기자");
    expect(t).not.toContain("[1]");
    expect(t).not.toContain("출처 목록");
  });

  it("검토용은 출처 번호·출처 목록·확인 사항 포함", () => {
    const t = draftToText(article, { withMarks: true });
    expect(t).toContain("[1]");
    expect(t).toContain("출처 목록");
    expect(t).toContain("수협.hwp");
    expect(t).toContain("⚠");
    expect(t).toContain("증가율 확인");
  });

  it("전화번호를 가린다", () => {
    expect(draftToText(article, { withMarks: false })).not.toMatch(/061-270-1234/);
  });

  it("파일 이름", () => {
    expect(exportFileName(article, "docx")).toBe("목포수협 위판액 1,234억_20261202.docx");
  });
});

describe("draftToDocx", () => {
  it("워드 파일에 제목과 형광 표시가 들어간다", async () => {
    const buf = await draftToDocx(article);
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
    expect(xml).toContain("목포수협 위판액 1,234억");
    expect(xml).toContain('w:highlight w:val="yellow"');
    expect(xml).not.toContain("061-270-1234");
  });
});
