import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { extractText } from "./docText";
import { fetchMail } from "./mail";
import { dataDir } from "./paths";
import { attachmentKind } from "./pressFilter";
import { writePressDraft } from "./pressDraft";
import { listAgencies, markMailProcessed, saveArticle } from "./store";
import { verifyDraft } from "./verify";
import { UnauthorizedError } from "./httpErrors";
import { withMeter } from "./meter";
import { withQuota } from "./quota";
import { getUser } from "./users";
import { NotFoundError } from "./httpErrors";
import { getPressItem, markPressDone } from "./press/pressStore";
import { getStyle, hasStyle, styleBlock } from "./style";
import { writeAdDraft, type AdLabel } from "./adDraft";
import type { Article, Length, Photo, Source } from "./types";

export const BODY_ONLY = "(본문)";

export class ExtractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractError";
  }
}

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif" };

function savePhotos(userId: string, articleId: string, files: { fileName: string; data: Buffer }[]): Photo[] {
  const photos = files.filter((f) => attachmentKind(f.fileName) === "photo");
  if (!photos.length) return [];
  const rel = path.join("photos", userId, articleId);
  fs.mkdirSync(path.join(dataDir(), rel), { recursive: true });
  return photos.map((f, i) => {
    const ext = f.fileName.toLowerCase().split(".").pop() ?? "jpg";
    const id = `p${i + 1}`;
    const file = path.join(rel, `${id}.${ext}`);
    fs.writeFileSync(path.join(dataDir(), file), f.data);
    return { id, fileName: f.fileName, mime: MIME[ext] ?? "application/octet-stream", path: file };
  });
}

/** 읽기 실패는 던지지 않고 사유 문자열로 돌려준다. 나머지 자료로 계속 진행하기 위해서다. */
async function readDoc(fileName: string, data: Buffer): Promise<{ text: string; truncated: boolean } | { skipped: string }> {
  const r = await extractText(fileName, data);
  return "error" in r ? { skipped: `${fileName}: ${r.error}` } : r;
}

async function build(
  userId: string,
  id: string,
  sources: Source[],
  photos: Photo[],
  length: Length,
  agencyId: string | null,
  skipped: string[] = [],
  extra: Partial<Article> = {},
): Promise<Article> {
  const user = getUser(userId);
  if (!user) throw new UnauthorizedError();
  const agencyName = agencyId ? listAgencies().find((a) => a.id === agencyId)?.name ?? null : null;
  const tier = user.plan === "paid" ? "pro" : "basic";
  const profile = tier === "pro" ? getStyle(userId) : null;
  const style = hasStyle(profile) ? styleBlock(profile) : undefined;
  const verified = await withQuota(user, "press", () =>
    withMeter({ userId, kind: "press" }, async () => verifyDraft(await writePressDraft(sources, { length, agencyName, tier, style }), sources)),
  );
  const draft = { ...verified, checkItems: [...skipped, ...verified.checkItems] };
  const article: Article = {
    id,
    userId,
    kind: "press",
    agencyId,
    title: draft.headline || sources[0].label,
    createdAt: new Date().toISOString(),
    length,
    sources,
    photos,
    draft,
    ...extra,
  };
  saveArticle(userId, article);
  return article;
}

export async function createFromMail(userId: string, uid: number, attachment: string, length: Length, agencyId: string | null = null): Promise<Article> {
  const mail = await fetchMail(uid);
  const today = new Date().toISOString().slice(0, 10);
  const sources: Source[] = [];
  const skipped: string[] = [];
  if (attachment !== BODY_ONLY) {
    const file = mail.files.find((f) => f.fileName === attachment);
    if (!file) throw new ExtractError(`메일에서 첨부파일 ${attachment}을(를) 찾지 못했습니다.`);
    const doc = await readDoc(file.fileName, file.data);
    if ("skipped" in doc) skipped.push(doc.skipped);
    else sources.push({ id: 1, label: file.fileName, origin: "mail", mailUid: uid, fileName: file.fileName, date: today, ...doc });
  }
  if (mail.bodyText.trim()) {
    sources.push({ id: sources.length + 1, label: "메일 본문", origin: "mail", mailUid: uid, date: today, text: mail.bodyText.trim().slice(0, 20000), truncated: mail.bodyText.length > 20000 });
  }
  if (!sources.length) throw new ExtractError(skipped[0] ?? "메일에 기사로 쓸 내용이 없습니다.");
  const id = randomUUID();
  const article = await build(userId, id, sources, savePhotos(userId, id, mail.files), length, agencyId, skipped);
  markMailProcessed(userId, uid, attachment, id);
  return article;
}

export async function createFromUpload(
  userId: string,
  files: { fileName: string; data: Buffer }[],
  pasted: string,
  length: Length,
  agencyId: string | null,
): Promise<Article> {
  const sources: Source[] = [];
  const skipped: string[] = [];
  for (const f of files.filter((f) => attachmentKind(f.fileName) !== "photo")) {
    const doc = await readDoc(f.fileName, f.data);
    if ("skipped" in doc) skipped.push(doc.skipped);
    else sources.push({ id: sources.length + 1, label: f.fileName, origin: "upload", fileName: f.fileName, date: null, ...doc });
  }
  if (pasted.trim()) {
    const text = pasted.trim();
    sources.push({ id: sources.length + 1, label: "붙여넣은 글", origin: "paste", date: null, text: text.slice(0, 20000), truncated: text.length > 20000 });
  }
  if (!sources.length) throw new ExtractError(skipped.length ? skipped.join(" / ") : "보도자료 파일을 올리거나 내용을 붙여넣어 주세요.");
  const id = randomUUID();
  return build(userId, id, sources, savePhotos(userId, id, files), length, agencyId, skipped);
}

/** 보도자료 목록의 항목(홈페이지 공용 또는 내 메일)으로 기사를 만든다. */
export async function createFromPressItem(userId: string, pressId: string, length: Length): Promise<Article> {
  const item = getPressItem(userId, pressId);
  if (!item) throw new NotFoundError("보도자료를 찾을 수 없어요");
  const date = (item.postedAt ?? item.fetchedAt).slice(0, 10);
  const origin = item.origin === "web" ? "web" : "mail";
  const sources: Source[] = [];
  const skipped: string[] = [];
  const files = item.files.map((f) => ({ fileName: f.name, data: fs.readFileSync(path.join(dataDir(), f.path)) }));
  for (const f of files.filter((x) => attachmentKind(x.fileName) === "doc")) {
    const doc = await readDoc(f.fileName, f.data);
    if ("skipped" in doc) skipped.push(doc.skipped);
    else sources.push({ id: sources.length + 1, label: f.fileName, origin, fileName: f.fileName, date, ...doc });
  }
  if (item.bodyText.trim()) {
    const text = item.bodyText.trim();
    sources.push({ id: sources.length + 1, label: item.origin === "web" ? `${item.from ?? "기관"} 게시글` : "메일 본문", origin, date, text: text.slice(0, 20000), truncated: text.length > 20000 });
  }
  if (!sources.length) throw new ExtractError(skipped[0] ?? "이 보도자료에는 기사로 쓸 내용이 없어요.");
  const id = randomUUID();
  const article = await build(userId, id, sources, savePhotos(userId, id, files), length, null, skipped, { pressId });
  markPressDone(userId, pressId, id);
  return article;
}

/** 올린 파일·붙여넣은 글에서 자료와 사진을 나눈다. */
async function collectUploads(files: { fileName: string; data: Buffer }[], pasted: string, pastedLabel: string) {
  const sources: Source[] = [];
  const skipped: string[] = [];
  for (const f of files.filter((f) => attachmentKind(f.fileName) !== "photo")) {
    const doc = await readDoc(f.fileName, f.data);
    if ("skipped" in doc) skipped.push(doc.skipped);
    else sources.push({ id: sources.length + 1, label: f.fileName, origin: "upload", fileName: f.fileName, date: null, ...doc });
  }
  if (pasted.trim()) {
    const text = pasted.trim();
    sources.push({ id: sources.length + 1, label: pastedLabel, origin: "paste", date: null, text: text.slice(0, 20000), truncated: text.length > 20000 });
  }
  return { sources, skipped };
}

/** 업체 광고 원고로 홍보기사를 만든다 (유료). */
export async function createAd(
  userId: string,
  files: { fileName: string; data: Buffer }[],
  pasted: string,
  opts: { label: AdLabel; memo: string; medical: boolean; length: Length },
): Promise<Article> {
  const user = getUser(userId);
  if (!user) throw new UnauthorizedError();
  const { sources, skipped } = await collectUploads(files, pasted, "광고 원고");
  if (!sources.length) throw new ExtractError(skipped.length ? skipped.join(" / ") : "광고 원고 파일을 올리거나 내용을 붙여넣어 주세요.");
  const profile = getStyle(userId);
  const style = hasStyle(profile) ? styleBlock(profile) : undefined;
  const verified = await withQuota(user, "ad", () =>
    withMeter({ userId, kind: "ad" }, async () => verifyDraft(await writeAdDraft(sources, { length: opts.length, memo: opts.memo, medical: opts.medical, style }), sources)),
  );
  const id = randomUUID();
  const draft = { ...verified, checkItems: [...skipped, ...verified.checkItems] };
  const article: Article = {
    id, userId, kind: "ad", label: opts.label, agencyId: null, title: draft.headline || "홍보기사", createdAt: new Date().toISOString(),
    length: opts.length, sources, photos: savePhotos(userId, id, files), draft,
  };
  saveArticle(userId, article);
  return article;
}
