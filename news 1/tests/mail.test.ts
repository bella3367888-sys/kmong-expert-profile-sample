import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-"));
process.env.NW_DB_PATH = path.join(dir, "t.db");
process.env.NW_SETTINGS_PATH = path.join(dir, "s.json");
const store = await import("@/lib/store");
const { saveSettings } = await import("@/lib/settings");
const { listInbox, fetchMail, MailAuthError } = await import("@/lib/mail");
import type { ImapClient, HeaderInfo } from "@/lib/mail";

function fake(headers: HeaderInfo[], opts: { authFail?: boolean; source?: Buffer } = {}) {
  const log: string[] = [];
  const client: ImapClient = {
    async connect() {
      log.push("connect");
      if (opts.authFail) {
        const e = new Error("Authentication failed") as Error & { authenticationFailed: boolean };
        e.authenticationFailed = true;
        throw e;
      }
    },
    async openReadOnly(box) { log.push(`open:${box}`); },
    async searchSince() { return headers.map((h) => h.uid); },
    async fetchHeaders(uids) { return headers.filter((h) => uids.includes(h.uid)); },
    async fetchSource() { return opts.source ?? Buffer.from(""); },
    async logout() { log.push("logout"); },
  };
  return { client, log };
}

const h = (uid: number, subject: string, date: string, att: string[] = [], from = "x@y.kr"): HeaderInfo => ({
  uid, subject, date, from, attachments: att.map((f) => ({ fileName: f, mime: "", size: 10 })),
});

describe("listInbox", () => {
  beforeEach(() => {
    store.resetForTests();
    saveSettings({ mailAddress: "me@naver.com", mailPassword: "pw" });
  });

  it("보도자료 후보만 최신순으로 돌려주고 읽기 전용으로 연다", async () => {
    const { client, log } = fake([
      h(1, "[보도자료] A", "2026-12-01T01:00:00Z"),
      h(2, "점심 약속", "2026-12-01T02:00:00Z"),
      h(3, "회의", "2026-12-02T01:00:00Z", ["b.hwp", "p.jpg"]),
    ]);
    const items = await listInbox("u1", 3, client);
    expect(items.map((i) => i.uid)).toEqual([3, 1]);
    expect(items[0].attachments.map((a) => a.kind)).toEqual(["doc", "photo"]);
    expect(log).toEqual(["connect", "open:INBOX", "logout"]);
  });

  it("이미 처리한 첨부는 processed에 기사 id가 들어 있다", async () => {
    store.markMailProcessed("u1", 3, "b.hwp", "art9");
    const { client } = fake([h(3, "회의", "2026-12-02T01:00:00Z", ["b.hwp"])]);
    const [item] = await listInbox("u1", 3, client);
    expect(item.processed).toEqual({ "b.hwp": "art9" });
  });

  it("발신자로 출입처를 분류한다", async () => {
    store.saveAgency({ id: "m", name: "목포시", category: "행정", senders: ["@mokpo.go.kr"], aliases: [] });
    const { client } = fake([h(5, "안내", "2026-12-02T01:00:00Z", [], "a@mokpo.go.kr")]);
    const [item] = await listInbox("u1", 3, client);
    expect(item.agencyId).toBe("m");
  });

  it("로그인 실패는 MailAuthError와 안내 문구", async () => {
    const { client } = fake([], { authFail: true });
    const err = await listInbox("u1", 3, client).catch((e) => e);
    expect(err).toBeInstanceOf(MailAuthError);
    expect(err.message).toContain("IMAP 사용");
    expect(err.message).toContain("앱 비밀번호");
  });

  it("메일 계정이 비어 있으면 MailAuthError", async () => {
    fs.writeFileSync(process.env.NW_SETTINGS_PATH!, JSON.stringify({}));
    const { client } = fake([]);
    expect(await listInbox("u1", 3, client).catch((e) => e)).toBeInstanceOf(MailAuthError);
  });
});

describe("fetchMail", () => {
  beforeEach(() => saveSettings({ mailAddress: "me@naver.com", mailPassword: "pw" }));

  it("본문과 첨부 파일을 꺼낸다", async () => {
    const raw = [
      "From: a@mokpo.go.kr", "To: me@naver.com", "Subject: =?UTF-8?B?" + Buffer.from("보도자료").toString("base64") + "?=",
      "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="B"', "", "--B",
      "Content-Type: text/plain; charset=utf-8", "", "본문입니다", "--B",
      'Content-Type: application/octet-stream; name="a.hwp"', 'Content-Disposition: attachment; filename="a.hwp"',
      "Content-Transfer-Encoding: base64", "", Buffer.from("HWPDATA").toString("base64"), "--B--", "",
    ].join("\r\n");
    const { client, log } = fake([], { source: Buffer.from(raw) });
    const m = await fetchMail(7, client);
    expect(m.bodyText).toContain("본문입니다");
    expect(m.files).toHaveLength(1);
    expect(m.files[0].fileName).toBe("a.hwp");
    expect(m.files[0].data.toString()).toBe("HWPDATA");
    expect(log).toContain("open:INBOX");
  });
});

describe("createFlow", () => {
  it("연결 중 오류가 나도 서버가 죽지 않도록 error 리스너를 단다", async () => {
    const { createFlow } = await import("@/lib/mail");
    const flow = createFlow({ mailAddress: "me@naver.com", mailPassword: "pw" });
    expect(flow.listenerCount("error")).toBeGreaterThan(0);
    expect(() => flow.emit("error", new Error("ETIMEOUT"))).not.toThrow();
  });
});
