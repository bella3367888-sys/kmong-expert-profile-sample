import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { useTempData, seedUser, req } from "./helpers";
const dir = useTempData();
process.env.INBOUND_SECRET = "s3cret-value";

const store = await import("@/lib/store");
const { receiveRaw, purgeOtherMail } = await import("@/lib/press/inbound");
const { listPress, getPressItem, listOtherMail } = await import("@/lib/press/pressStore");
const route = await import("@/app/api/inbound/route");

function mime(o: { subject: string; from?: string; id?: string; body?: string; attach?: { name: string; data: string }; inlineLogo?: boolean }) {
  const b = "BOUNDARY42";
  const parts = [
    `From: ${o.from ?? "홍보팀 <press@mokpo.go.kr>"}`,
    `To: tokuser100@in.example.kr`,
    `Subject: =?UTF-8?B?${Buffer.from(o.subject).toString("base64")}?=`,
    `Message-ID: <${o.id ?? Math.random().toString(36)}@mokpo.go.kr>`,
    `Date: Wed, 03 Dec 2026 09:00:00 +0900`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="${b}"`,
    ``,
    `--${b}`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    Buffer.from(o.body ?? "보도자료를 보내드립니다.").toString("base64"),
  ];
  if (o.attach) {
    parts.push(`--${b}`, `Content-Type: application/pdf; name="=?UTF-8?B?${Buffer.from(o.attach.name).toString("base64")}?="`,
      `Content-Disposition: attachment; filename="=?UTF-8?B?${Buffer.from(o.attach.name).toString("base64")}?="`, `Content-Transfer-Encoding: base64`, ``,
      Buffer.from(o.attach.data).toString("base64"));
  }
  if (o.inlineLogo) {
    parts.push(`--${b}`, `Content-Type: image/png; name="logo.png"`, `Content-Disposition: inline; filename="logo.png"`, `Content-ID: <logo1>`,
      `Content-Transfer-Encoding: base64`, ``, Buffer.from("PNG").toString("base64"));
  }
  parts.push(`--${b}--`, ``);
  return Buffer.from(parts.join("\r\n"));
}

describe("전용 수신 주소", () => {
  beforeEach(async () => {
    store.resetForTests();
    await seedUser("user1", "free");
    await seedUser("user2", "free");
  });

  it("보도자료 메일은 그 사용자의 목록에만 보인다", async () => {
    const r = await receiveRaw(mime({ subject: "[보도자료] 목포시 해양관광 계획", attach: { name: "관광.pdf", data: "%PDF" } }), "tokuser100@in.example.kr");
    expect(r.stored).toBe("press");
    const mine = listPress("user1", { days: 3 });
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ origin: "mail", title: "[보도자료] 목포시 해양관광 계획" });
    expect(mine[0].files.map((f) => f.name)).toEqual(["관광.pdf"]);
    expect(listPress("user2", { days: 3 })).toHaveLength(0);
    expect(getPressItem("user2", mine[0].id)).toBeNull();
    const item = getPressItem("user1", mine[0].id)!;
    expect(fs.readFileSync(path.join(dir, item.files[0].path)).toString()).toBe("%PDF");
  });

  it("수신 주소는 대소문자·표시 이름과 상관없이 찾는다", async () => {
    expect((await receiveRaw(mime({ subject: "보도자료" }), "기자 <TOKUSER100@in.example.kr>")).stored).toBe("press");
  });

  it("모르는 주소는 버린다", async () => {
    expect((await receiveRaw(mime({ subject: "[보도자료] x" }), "nobody@in.example.kr")).stored).toBe("ignored");
  });

  it("같은 메일이 두 번 와도 한 번만 저장", async () => {
    const raw = mime({ subject: "[보도자료] 중복", id: "same-1" });
    await receiveRaw(raw, "tokuser100@in.example.kr");
    expect((await receiveRaw(raw, "tokuser100@in.example.kr")).stored).toBe("duplicate");
    expect(listPress("user1", { days: 3 })).toHaveLength(1);
  });

  it("본문 안 로고 이미지(inline)는 사진으로 저장하지 않는다", async () => {
    await receiveRaw(mime({ subject: "[보도자료] 로고", inlineLogo: true }), "tokuser100@in.example.kr");
    expect(listPress("user1", { days: 3 })[0].files).toEqual([]);
  });

  it("네이버 자동전달 확인 메일과 보도자료 아닌 메일은 기타 메일로", async () => {
    expect((await receiveRaw(mime({ subject: "[네이버 메일] 자동전달 설정 확인", from: "네이버 <mail@naver.com>", body: "확인 링크 https://mail.naver.com/x" }), "tokuser100@in.example.kr")).stored).toBe("other");
    expect((await receiveRaw(mime({ subject: "점심 약속", from: "friend@gmail.com" }), "tokuser100@in.example.kr")).stored).toBe("other");
    const other = listOtherMail("user1");
    expect(other.map((o) => o.subject)).toEqual(expect.arrayContaining(["[네이버 메일] 자동전달 설정 확인", "점심 약속"]));
    expect(other.find((o) => o.subject.includes("자동전달"))!.bodyText).toContain("https://mail.naver.com/x");
    expect(listOtherMail("user2")).toHaveLength(0);
  });

  it("7일 지난 기타 메일은 지운다", async () => {
    await receiveRaw(mime({ subject: "점심 약속", from: "friend@gmail.com" }), "tokuser100@in.example.kr");
    expect(purgeOtherMail(new Date(Date.now() + 6 * 86400_000))).toBe(0);
    expect(purgeOtherMail(new Date(Date.now() + 8 * 86400_000))).toBe(1);
    expect(listOtherMail("user1")).toHaveLength(0);
  });

  it("웹훅: 비밀값이 틀리면 401, 맞으면 저장", async () => {
    const raw = mime({ subject: "[보도자료] 웹훅" });
    const bad = await route.POST(req("/api/inbound", { method: "POST", body: raw, headers: { "x-inbound-secret": "wrong", "x-rcpt-to": "tokuser100@in.example.kr" } }));
    expect(bad.status).toBe(401);
    const ok = await route.POST(req("/api/inbound", { method: "POST", body: raw, headers: { "x-inbound-secret": "s3cret-value", "x-rcpt-to": "tokuser100@in.example.kr" } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ stored: "press" });
  });
});

describe("긴 한글 첨부 이름", () => {
  it("파일 이름이 길어도 저장된다 (바이트 기준으로 줄임)", async () => {
    const { savePressItem, getPressItem } = await import("@/lib/press/pressStore");
    const long = "서해지방해양경찰청 보도자료 ".repeat(12) + ".hwp";
    const id = savePressItem({ origin: "web", userId: null, agencyCode: "wrcg", region: "목포", title: "t", url: null, from: null, postedAt: null, bodyText: "b",
      files: [{ name: long, data: Buffer.from("x") }], dedupeKey: "long-name" })!;
    const f = getPressItem("any", id)!.files[0];
    expect(f.name).toBe(long);
    expect(Buffer.byteLength(path.basename(f.path))).toBeLessThanOrEqual(200);
    expect(f.path.endsWith(".hwp")).toBe(true);
    expect(fs.readFileSync(path.join(dir, f.path)).toString()).toBe("x");
  });
});
