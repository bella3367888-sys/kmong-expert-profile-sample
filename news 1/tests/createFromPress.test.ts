import { describe, it, expect, vi, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { Draft } from "@/lib/types";
import { seedUser } from "./helpers";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-"));
process.env.NW_DB_PATH = path.join(dir, "t.db");
process.env.NW_DATA_DIR = dir;

const fetchMail = vi.fn();
const extractText = vi.fn();
const writePressDraft = vi.fn();
const verifyDraft = vi.fn();
vi.mock("@/lib/mail", () => ({ fetchMail: (...a: unknown[]) => fetchMail(...a) }));
vi.mock("@/lib/docText", () => ({ extractText: (...a: unknown[]) => extractText(...a) }));
vi.mock("@/lib/pressDraft", () => ({ writePressDraft: (...a: unknown[]) => writePressDraft(...a) }));
vi.mock("@/lib/verify", () => ({ verifyDraft: (...a: unknown[]) => verifyDraft(...a) }));

const store = await import("@/lib/store");
const { createFromMail, createFromUpload, ExtractError } = await import("@/lib/createFromPress");

const draft: Draft = { headline: "수협 위판 1234억", subhead: "", lead: { text: "리드.", sourceIds: [1] }, body: [], checkItems: [] };

describe("createFromMail", () => {
  beforeEach(async () => {
    store.resetForTests();
    await seedUser("u1", "paid", "admin");
    [fetchMail, extractText, writePressDraft, verifyDraft].forEach((f) => f.mockReset());
    writePressDraft.mockResolvedValue(draft);
    verifyDraft.mockImplementation(async (d: Draft) => ({ ...d, lead: { ...d.lead, status: "ok" } }));
  });

  it("첨부와 메일 본문으로 기사를 만들고 사진을 저장하고 처리 기록을 남긴다", async () => {
    fetchMail.mockResolvedValue({
      bodyText: "보도자료 송부합니다",
      files: [
        { fileName: "위판.hwp", mime: "application/x-hwp", data: Buffer.from("H") },
        { fileName: "사진1.jpg", mime: "image/jpeg", data: Buffer.from("JPEGDATA") },
      ],
    });
    extractText.mockResolvedValue({ text: "위판액 1,234억원", truncated: false });
    const a = await createFromMail("u1", 42, "위판.hwp", "normal");
    expect(a.sources.map((s) => s.label)).toEqual(["위판.hwp", "메일 본문"]);
    expect(a.sources[0]).toMatchObject({ id: 1, origin: "mail", mailUid: 42, text: "위판액 1,234억원" });
    expect(a.photos).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, a.photos[0].path)).toString()).toBe("JPEGDATA");
    expect(a.title).toBe("수협 위판 1234억");
    expect(a.draft?.lead.status).toBe("ok");
    expect(store.getArticle("u1", a.id)).toEqual(a);
    expect(store.processedMap("u1")["42:위판.hwp"]).toBe(a.id);
  });

  it("본문만 있는 메일은 (본문)으로 처리한다", async () => {
    fetchMail.mockResolvedValue({ bodyText: "목포시는 2일 발표했다", files: [] });
    const a = await createFromMail("u1", 7, "(본문)", "short");
    expect(a.sources).toHaveLength(1);
    expect(a.sources[0].label).toBe("메일 본문");
    expect(store.processedMap("u1")["7:(본문)"]).toBe(a.id);
  });

  it("첨부를 읽지 못하면 ExtractError, 기사는 저장하지 않는다", async () => {
    fetchMail.mockResolvedValue({ bodyText: "", files: [{ fileName: "x.hwp", mime: "", data: Buffer.from("x") }] });
    extractText.mockResolvedValue({ error: "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요." });
    const err = await createFromMail("u1", 9, "x.hwp", "normal").catch((e) => e);
    expect(err).toBeInstanceOf(ExtractError);
    expect(err.message).toContain("PDF로 저장");
    expect(store.listArticles("u1")).toHaveLength(0);
    expect(store.processedMap("u1")["9:x.hwp"]).toBeUndefined();
  });
});

describe("createFromUpload", () => {
  beforeEach(async () => {
    store.resetForTests();
    await seedUser("u1", "paid", "admin");
    [extractText, writePressDraft, verifyDraft].forEach((f) => f.mockReset());
    writePressDraft.mockResolvedValue(draft);
    verifyDraft.mockImplementation(async (d: Draft) => d);
  });

  it("문서·붙여넣기는 자료로, 사진은 사진으로", async () => {
    extractText.mockResolvedValue({ text: "본문", truncated: false });
    const a = await createFromUpload("u1", 
      [{ fileName: "a.pdf", data: Buffer.from("P") }, { fileName: "b.png", data: Buffer.from("PNG") }],
      "붙여넣은 글",
      "long",
      "default-1",
    );
    expect(a.sources.map((s) => [s.label, s.origin])).toEqual([["a.pdf", "upload"], ["붙여넣은 글", "paste"]]);
    expect(a.photos.map((p) => p.fileName)).toEqual(["b.png"]);
    expect(a.agencyId).toBe("default-1");
  });

  it("자료가 하나도 없으면 ExtractError", async () => {
    const err = await createFromUpload("u1", [], "  ", "normal", null).catch((e) => e);
    expect(err).toBeInstanceOf(ExtractError);
    expect(err.message).toContain("보도자료 파일을 올리거나");
  });
});

describe("읽지 못한 파일은 건너뛰고 계속", () => {
  const HWP_ERR = "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요.";
  beforeEach(async () => {
    store.resetForTests();
    await seedUser("u1", "paid", "admin");
    [fetchMail, extractText, writePressDraft, verifyDraft].forEach((f) => f.mockReset());
    writePressDraft.mockResolvedValue(draft);
    verifyDraft.mockImplementation(async (d: Draft) => d);
    extractText.mockImplementation(async (name: string) => (name.endsWith(".hwp") ? { error: HWP_ERR } : { text: "PDF 본문", truncated: false }));
  });

  it("올리기: 깨진 한글 + 정상 PDF → PDF로 기사, 확인 항목에 사유", async () => {
    const a = await createFromUpload("u1", [{ fileName: "x.hwp", data: Buffer.from("x") }, { fileName: "y.pdf", data: Buffer.from("y") }], "", "normal", null);
    expect(a.sources.map((s) => s.label)).toEqual(["y.pdf"]);
    expect(a.draft?.checkItems).toContain(`x.hwp: ${HWP_ERR}`);
  });

  it("메일: 첨부를 못 읽어도 메일 본문이 있으면 본문으로 기사", async () => {
    fetchMail.mockResolvedValue({ bodyText: "보도자료 본문 내용", files: [{ fileName: "x.hwp", mime: "", data: Buffer.from("x") }] });
    const a = await createFromMail("u1", 5, "x.hwp", "normal");
    expect(a.sources.map((s) => s.label)).toEqual(["메일 본문"]);
    expect(a.draft?.checkItems).toContain(`x.hwp: ${HWP_ERR}`);
    expect(store.processedMap("u1")["5:x.hwp"]).toBe(a.id);
  });

  it("쓸 수 있는 자료가 하나도 없으면 사유와 함께 ExtractError", async () => {
    const err = await createFromUpload("u1", [{ fileName: "x.hwp", data: Buffer.from("x") }], "", "normal", null).catch((e) => e);
    expect(err).toBeInstanceOf(ExtractError);
    expect(err.message).toContain(HWP_ERR);
  });
});

describe("요금제에 따른 모델 등급과 한도", () => {
  beforeEach(async () => {
    store.resetForTests();
    [extractText, writePressDraft, verifyDraft].forEach((f) => f.mockReset());
    writePressDraft.mockResolvedValue(draft);
    verifyDraft.mockImplementation(async (d: Draft) => d);
    await seedUser("free1", "free");
    await seedUser("paid1", "paid");
  });

  it("무료 사용자는 basic, 유료 사용자는 pro로 쓴다", async () => {
    await createFromUpload("free1", [], "자료 본문", "normal", null);
    expect(writePressDraft.mock.calls[0][1].tier).toBe("basic");
    await createFromUpload("paid1", [], "자료 본문", "normal", null);
    expect(writePressDraft.mock.calls[1][1].tier).toBe("pro");
  });

  it("성공한 건만 하루 한도에 들어가고, 실패하면 되돌린다", async () => {
    const { usageSummary } = await import("@/lib/quota");
    const users = await import("@/lib/users");
    writePressDraft.mockRejectedValueOnce(new Error("AI 오류"));
    await expect(createFromUpload("free1", [], "자료 본문", "normal", null)).rejects.toThrow("AI 오류");
    expect(usageSummary(users.getUser("free1")!).pressLeft).toBe(5);
    await createFromUpload("free1", [], "자료 본문", "normal", null);
    expect(usageSummary(users.getUser("free1")!).pressLeft).toBe(4);
  });

  it("한도를 다 쓰면 AI를 부르지 않고 402", async () => {
    const { setConfig } = await import("@/lib/config");
    setConfig({ free_daily_press: 0 });
    const err = await createFromUpload("free1", [], "자료 본문", "normal", null).catch((e) => e);
    expect(err.status).toBe(402);
    expect(writePressDraft).not.toHaveBeenCalled();
  });
});
