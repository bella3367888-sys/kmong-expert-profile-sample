import { getDb } from "../db";
import { maskPII } from "../privacy";
import type { Source } from "../types";
import { naverSearch, type SearchKind } from "./search";

export interface CritiqueInput {
  agency: string;
  keywords: string;
  days: number;
  tips: string;
  urls: string[];
}

const KIND_LABEL: Record<SearchKind, string> = { news: "뉴스", blog: "블로그", cafearticle: "카페" };

/** 검색 결과, 기관 보도자료(해명 포함), 제보를 자료 목록으로 모은다. */
export async function gatherMaterials(input: CritiqueInput): Promise<Source[]> {
  const query = `${input.agency} ${input.keywords}`.trim();
  const minDate = new Date(Date.now() - input.days * 86400_000).toISOString().slice(0, 10);
  const results = (await Promise.all((["news", "blog", "cafearticle"] as SearchKind[]).map((k) => naverSearch(k, query, k === "news" ? 20 : 10))))
    .flat()
    .filter((r) => !r.date || r.date >= minDate);
  const sources: Source[] = [];
  const add = (s: Omit<Source, "id">) => sources.push({ ...s, id: sources.length + 1 });

  for (const r of results.slice(0, 30)) {
    add({ label: `[${KIND_LABEL[r.kind]}] ${r.title}`, origin: "web", date: r.date, text: `${r.title}\n${r.description}\n출처: ${r.link}`, truncated: false });
  }
  // 기관이 낸 보도자료·해명 (공용 수집분)
  const since = new Date(Date.now() - input.days * 86400_000).toISOString();
  const agencyKey = input.agency.trim();
  const press = getDb()
    .prepare(
      `SELECT title, body_text, posted_at, fetched_at FROM press_items WHERE user_id IS NULL AND COALESCE(posted_at, fetched_at) >= ?
       AND (title LIKE ? OR from_addr LIKE ?) ORDER BY COALESCE(posted_at, fetched_at) DESC LIMIT 5`,
    )
    .all(since, `%${agencyKey}%`, `%${agencyKey}%`) as { title: string; body_text: string; posted_at: string | null; fetched_at: string }[];
  for (const p of press) {
    const text = p.body_text.trim();
    add({ label: `[기관 보도자료] ${p.title}`, origin: "web", date: (p.posted_at ?? p.fetched_at).slice(0, 10), text: text.slice(0, 6000), truncated: text.length > 6000 });
  }
  if (input.tips.trim()) add({ label: "[제보] 기자가 입력한 제보", origin: "paste", date: null, text: maskPII(input.tips.trim()).slice(0, 6000), truncated: false });
  for (const u of input.urls.filter(Boolean).slice(0, 5)) add({ label: `[참고 주소] ${u}`, origin: "paste", date: null, text: `기자가 참고로 적은 주소: ${u}`, truncated: false });
  return sources;
}
