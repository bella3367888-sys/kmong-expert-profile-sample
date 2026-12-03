const LEGACY = "legacy";
import { ImapFlow } from "imapflow";
import type { MessageStructureObject } from "imapflow";
import { simpleParser } from "mailparser";
import { getSettings } from "./settings";
import { listAgencies, processedMap } from "./store";
import { attachmentKind, isPressCandidate, matchAgency, type MailAttachment } from "./pressFilter";

export interface HeaderInfo {
  uid: number;
  date: string;
  from: string;
  subject: string;
  attachments: { fileName: string; mime: string; size: number }[];
}

/** 메일함 접근에 필요한 최소 기능. 쓰기(플래그·이동·삭제) 기능은 일부러 두지 않는다. */
export interface ImapClient {
  connect(): Promise<void>;
  openReadOnly(box: string): Promise<void>;
  searchSince(date: Date): Promise<number[]>;
  fetchHeaders(uids: number[]): Promise<HeaderInfo[]>;
  fetchSource(uid: number): Promise<Buffer>;
  logout(): Promise<void>;
}

export interface InboxItem {
  uid: number;
  date: string;
  from: string;
  subject: string;
  agencyId: string | null;
  attachments: MailAttachment[];
  processed: Record<string, string>;
}

export interface FetchedMail {
  bodyText: string;
  files: { fileName: string; mime: string; data: Buffer }[];
}

export class MailAuthError extends Error {
  constructor(cause?: unknown) {
    super(
      "네이버 메일에 로그인하지 못했습니다. 네이버 메일 환경설정에서 IMAP 사용을 켜고, 2단계 인증을 쓰는 경우 앱 비밀번호를 설정에 입력하세요.",
      { cause },
    );
    this.name = "MailAuthError";
  }
}

function collectAttachments(node: MessageStructureObject | undefined, out: HeaderInfo["attachments"]) {
  if (!node) return;
  const name = node.dispositionParameters?.filename ?? node.parameters?.name;
  if (name && !node.childNodes) out.push({ fileName: name, mime: node.type, size: node.size ?? 0 });
  node.childNodes?.forEach((c) => collectAttachments(c, out));
}

export function createFlow(s: { mailAddress: string; mailPassword: string }): ImapFlow {
  const flow = new ImapFlow({
    host: "imap.naver.com",
    port: 993,
    secure: true,
    auth: { user: s.mailAddress, pass: s.mailPassword },
    logger: false,
  });
  // 로그인 뒤 소켓 시간 초과 등은 'error' 이벤트로 온다. 리스너가 없으면 서버 프로세스가 죽는다.
  // 진행 중인 명령은 따로 실패 처리되므로 여기서는 코드만 남긴다.
  flow.on("error", (e: Error & { code?: string }) => console.error("[news-writer] IMAP 연결 오류:", e.code ?? e.name));
  return flow;
}

export function naverImapClient(): ImapClient {
  const flow = createFlow(getSettings());
  return {
    connect: () => flow.connect(),
    async openReadOnly(box) {
      await flow.mailboxOpen(box, { readOnly: true });
    },
    async searchSince(date) {
      const r = await flow.search({ since: date }, { uid: true });
      return Array.isArray(r) ? r : [];
    },
    async fetchHeaders(uids) {
      if (uids.length === 0) return [];
      const out: HeaderInfo[] = [];
      for await (const m of flow.fetch(uids, { uid: true, envelope: true, bodyStructure: true, internalDate: true }, { uid: true })) {
        const attachments: HeaderInfo["attachments"] = [];
        collectAttachments(m.bodyStructure, attachments);
        const d = m.envelope?.date ?? m.internalDate;
        out.push({
          uid: m.uid,
          date: d ? new Date(d).toISOString() : "",
          from: m.envelope?.from?.[0]?.address ?? "",
          subject: m.envelope?.subject ?? "",
          attachments,
        });
      }
      return out;
    },
    async fetchSource(uid) {
      // source 조회는 BODY.PEEK[]로 요청되어 읽음 표시를 바꾸지 않는다.
      const m = await flow.fetchOne(String(uid), { source: true }, { uid: true });
      return m && m.source ? m.source : Buffer.alloc(0);
    },
    logout: () => flow.logout(),
  };
}

async function withClient<T>(client: ImapClient | undefined, fn: (c: ImapClient) => Promise<T>): Promise<T> {
  const s = getSettings();
  if (!s.mailAddress || !s.mailPassword) throw new MailAuthError();
  const c = client ?? naverImapClient();
  try {
    await c.connect();
  } catch (e) {
    if ((e as { authenticationFailed?: boolean }).authenticationFailed) throw new MailAuthError(e);
    throw e;
  }
  try {
    await c.openReadOnly("INBOX");
    return await fn(c);
  } finally {
    await c.logout().catch(() => {});
  }
}

export async function listInbox(days?: number, client?: ImapClient): Promise<InboxItem[]> {
  const n = days ?? getSettings().inboxDays;
  const since = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  const headers = await withClient(client, async (c) => c.fetchHeaders(await c.searchSince(since)));
  const agencies = listAgencies();
  const done = processedMap(LEGACY);
  return headers
    .map((h) => {
      const attachments: MailAttachment[] = h.attachments.map((a) => ({ ...a, kind: attachmentKind(a.fileName) }));
      const processed: Record<string, string> = {};
      for (const [key, articleId] of Object.entries(done)) {
        const [uid, ...rest] = key.split(":");
        if (Number(uid) === h.uid) processed[rest.join(":")] = articleId;
      }
      return { uid: h.uid, date: h.date, from: h.from, subject: h.subject, agencyId: matchAgency(h.from, agencies), attachments, processed };
    })
    .filter((m) => isPressCandidate(m, agencies))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function fetchMail(uid: number, client?: ImapClient): Promise<FetchedMail> {
  const source = await withClient(client, (c) => c.fetchSource(uid));
  const parsed = await simpleParser(source);
  return {
    bodyText: (parsed.text ?? "").trim(),
    files: parsed.attachments.map((a) => ({
      fileName: a.filename ?? "첨부파일",
      mime: a.contentType,
      data: a.content,
    })),
  };
}
