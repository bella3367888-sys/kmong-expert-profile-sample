import { describe, it, expect, vi, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { makeUser } from "./helpers";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-"));
process.env.NW_DB_PATH = path.join(dir, "t.db");
process.env.NW_SETTINGS_PATH = path.join(dir, "s.json");
process.env.NW_DATA_DIR = dir;

const listInbox = vi.fn();
const createFromMail = vi.fn();
vi.mock("@/lib/mail", async (orig) => ({ ...(await orig<typeof import("@/lib/mail")>()), listInbox: (...a: unknown[]) => listInbox(...a) }));
vi.mock("@/lib/createFromPress", async (orig) => ({
  ...(await orig<typeof import("@/lib/createFromPress")>()),
  createFromMail: (...a: unknown[]) => createFromMail(...a),
}));

const { MailAuthError } = await import("@/lib/mail");
const { ExtractError } = await import("@/lib/createFromPress");
const store = await import("@/lib/store");
const settingsRoute = await import("@/app/api/settings/route");
const inboxRoute = await import("@/app/api/inbox/route");
const articlesRoute = await import("@/app/api/articles/route");
const articleRoute = await import("@/app/api/articles/[id]/route");
const agenciesRoute = await import("@/app/api/agencies/route");

let cookie = "";
const json = (body: unknown, method = "POST") =>
  new Request("http://localhost/x", { method, body: JSON.stringify(body), headers: { "content-type": "application/json", cookie } });
const get = (url: string) => new Request(`http://localhost${url}`, { headers: { cookie } });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("API", () => {
  let adminId = "";
  beforeEach(async () => {
    store.resetForTests();
    const admin = await makeUser("admin@x.kr");
    cookie = admin.cookie;
    adminId = admin.user.id;
    listInbox.mockReset();
    createFromMail.mockReset();
  });

  it("설정 응답에 비밀값 원문이 없다", async () => {
    await settingsRoute.PUT(json({ anthropicApiKey: "sk-ant-secretvalue-9999", mailPassword: "mypassword1234" }, "PUT"));
    const body = await (await settingsRoute.GET(get("/api/settings"))).json();
    const text = JSON.stringify(body);
    expect(text).not.toContain("secretvalue");
    expect(text).not.toContain("mypassword");
    expect(body.anthropicApiKey).toBe("••••9999");
  });

  it("메일 로그인 실패는 400과 IMAP 안내", async () => {
    listInbox.mockRejectedValue(new MailAuthError());
    const res = await inboxRoute.GET(get("/api/inbox?days=3"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("IMAP");
  });

  it("보도자료함 목록을 돌려준다", async () => {
    listInbox.mockResolvedValue([{ uid: 1 }]);
    const res = await inboxRoute.GET(get("/api/inbox?days=5"));
    expect(await res.json()).toEqual([{ uid: 1 }]);
    expect(listInbox).toHaveBeenCalledWith(adminId, 5);
  });

  it("첨부를 읽지 못하면 422와 안내 문구", async () => {
    createFromMail.mockRejectedValue(new ExtractError("x.hwp: 읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요."));
    const res = await articlesRoute.POST(json({ from: "mail", uid: 9, attachment: "x.hwp", length: "normal" }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("PDF로 저장");
  });

  it("메일로 기사를 만들면 기사를 돌려준다", async () => {
    createFromMail.mockResolvedValue({ id: "a1" });
    const res = await articlesRoute.POST(json({ from: "mail", uid: 9, attachment: "x.hwp", length: "short", agencyId: "default-1" }));
    expect(res.status).toBe(200);
    expect(createFromMail).toHaveBeenCalledWith(adminId, 9, "x.hwp", "short", "default-1");
  });

  it("없는 기사는 404", async () => {
    const res = await articleRoute.GET(get("/x"), params("nope"));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("기사를 찾을 수 없습니다");
  });

  it("기사 수정 저장", async () => {
    store.saveArticle(adminId, { id: "a2", userId: adminId, kind: "press", agencyId: null, title: "t", createdAt: "2026-12-02", length: "normal", sources: [], photos: [], draft: null });
    const res = await articleRoute.PUT(json({ title: "새 제목" }, "PUT"), params("a2"));
    expect(res.status).toBe(200);
    expect(store.getArticle(adminId, "a2")?.title).toBe("새 제목");
  });

  it("출입처 추가는 이름이 필요하다", async () => {
    expect((await agenciesRoute.POST(json({ name: " " }))).status).toBe(400);
    const res = await agenciesRoute.POST(json({ name: "목포해양대", category: "기타", senders: ["@mmu.ac.kr"], aliases: [] }));
    expect(res.status).toBe(200);
    expect(store.listAgencies().some((a) => a.name === "목포해양대")).toBe(true);
  });
});
