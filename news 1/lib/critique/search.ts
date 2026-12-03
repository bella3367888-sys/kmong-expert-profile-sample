import { BadRequestError } from "../httpErrors";
import { getSettings } from "../settings";

export type SearchKind = "news" | "blog" | "cafearticle";
export interface SearchResult {
  title: string;
  link: string;
  description: string;
  date: string | null;
  kind: SearchKind;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&lt;": "<", "&gt;": ">", "&#39;": "'", "&apos;": "'", "&nbsp;": " " };

export function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/&(amp|quot|lt|gt|#39|apos|nbsp);/g, (m) => ENTITIES[m] ?? m).replace(/\s+/g, " ").trim();
}

function keys(): { id: string; secret: string } {
  const s = getSettings();
  const id = process.env.NAVER_CLIENT_ID || s.naverClientId;
  const secret = process.env.NAVER_CLIENT_SECRET || s.naverClientSecret;
  if (!id || !secret) throw new BadRequestError("네이버 검색 키가 설정되지 않았어요. 운영자에게 문의해 주세요.");
  return { id, secret };
}

function toDate(item: Record<string, string>): string | null {
  if (item.pubDate) {
    const d = new Date(item.pubDate);
    return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  }
  const p = item.postdate;
  return p && /^\d{8}$/.test(p) ? `${p.slice(0, 4)}-${p.slice(4, 6)}-${p.slice(6, 8)}` : null;
}

/** 네이버 검색 API (뉴스·블로그·카페). */
export async function naverSearch(kind: SearchKind, query: string, display = 20, f: typeof fetch = fetch): Promise<SearchResult[]> {
  const k = keys();
  const url = `https://openapi.naver.com/v1/search/${kind}.json?query=${encodeURIComponent(query)}&display=${display}&sort=date`;
  const res = await f(url, { headers: { "X-Naver-Client-Id": k.id, "X-Naver-Client-Secret": k.secret } });
  if (res.status === 401 || res.status === 403) throw new BadRequestError("네이버 검색 키가 맞지 않아요. 운영자에게 문의해 주세요.");
  if (!res.ok) throw new Error(`네이버 검색 오류 HTTP ${res.status}`);
  const body = (await res.json()) as { items?: Record<string, string>[] };
  return (body.items ?? []).map((it) => ({
    title: stripTags(it.title ?? ""),
    link: it.originallink || it.link || "",
    description: stripTags(it.description ?? ""),
    date: toDate(it),
    kind,
  }));
}
