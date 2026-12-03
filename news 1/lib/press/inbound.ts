import { createHash, randomUUID } from "node:crypto";
import { simpleParser } from "mailparser";
import { getDb } from "../db";
import { attachmentKind, isPressCandidate, matchAgency } from "../pressFilter";
import { listAgencies } from "../store";
import { findUserByInboxToken } from "../users";
import { savePressItem } from "./pressStore";

export type InboundResult = { stored: "press" | "other" | "ignored" | "duplicate" };

/** "이름 <addr@host>" 또는 "addr@host"에서 @ 앞부분(수신 토큰)을 뽑는다. */
export function localPart(rcpt: string): string {
  const m = rcpt.match(/<([^>]+)>/);
  const addr = (m ? m[1] : rcpt).trim().toLowerCase();
  return addr.split("@")[0] ?? "";
}

const NAVER_FORWARD = /자동\s?전달/;
const OTHER_TTL_MS = 7 * 86400_000;

/** 전달 메일 원문(MIME)을 받아 수신 토큰의 사용자에게 저장한다. */
export async function receiveRaw(raw: Buffer, rcpt: string): Promise<InboundResult> {
  const user = findUserByInboxToken(localPart(rcpt));
  if (!user) return { stored: "ignored" };
  const parsed = await simpleParser(raw);
  const subject = (parsed.subject ?? "").trim();
  const from = parsed.from?.value[0]?.address ?? parsed.from?.text ?? "";
  const messageId = parsed.messageId ?? createHash("sha256").update(raw).digest("hex");
  const dedupeKey = `mail:${user.id}:${messageId}`;
  const files = parsed.attachments
    .filter((a) => !a.related && a.contentDisposition !== "inline") // 본문 속 로고·서명 이미지는 제외
    .map((a) => ({ name: a.filename ?? "첨부파일", data: a.content }));
  const agencies = listAgencies();
  const bodyText = (parsed.text ?? "").trim();
  const press =
    !NAVER_FORWARD.test(subject) &&
    isPressCandidate({ subject, from, attachments: files.map((f) => ({ fileName: f.name, mime: "", size: f.data.length, kind: attachmentKind(f.name) })) }, agencies);

  if (press) {
    const id = savePressItem({
      origin: "mail", userId: user.id, agencyCode: matchAgency(from, agencies), region: null, title: subject, url: null,
      from, postedAt: (parsed.date ?? new Date()).toISOString(), bodyText, files, dedupeKey,
    });
    return { stored: id ? "press" : "duplicate" };
  }
  const res = getDb()
    .prepare("INSERT OR IGNORE INTO other_mail (id, user_id, subject, from_addr, received_at, body_text, dedupe_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(randomUUID(), user.id, subject || "(제목 없음)", from, new Date().toISOString(), bodyText.slice(0, 20000), dedupeKey);
  return { stored: res.changes ? "other" : "duplicate" };
}

/** 받은 지 7일 지난 기타 메일을 지운다. 지운 개수를 돌려준다. */
export function purgeOtherMail(now = new Date()): number {
  return getDb().prepare("DELETE FROM other_mail WHERE received_at < ?").run(new Date(now.getTime() - OTHER_TTL_MS).toISOString()).changes;
}
