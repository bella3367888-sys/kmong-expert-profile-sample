import Anthropic from "@anthropic-ai/sdk";
import { apiKey, ClaudeError, MODEL_BY_TIER } from "../claude";
import { recordUsage } from "../meter";
import { RESEARCH_SYSTEM } from "../prompts";
import type { Source } from "../types";

/** 공식 기록으로 인정하는 누리집: 정부·지자체·의회·국회(.go.kr)와 중앙회·공공 금융기관. */
const OFFICIAL_HOSTS = [
  "suhyup.co.kr", "nonghyup.com", "cu.co.kr", "nfcf.or.kr", "kfcc.co.kr", "fss.or.kr", "korea.kr", "kosis.kr", "forest.or.kr",
  "hira.or.kr", "nhis.or.kr", "kosha.or.kr", "kcomwel.or.kr", "kalis.or.kr", "kistec.or.kr",
];
// 빅카인즈(bigkinds.or.kr)는 언론 기사 모음이라 근거로 쓰지 않는다.

export function isOfficialUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.endsWith(".go.kr")) return true;
    return OFFICIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

type Block = { type: string; [k: string]: unknown };
type Citation = { type: string; url?: string; title?: string | null; cited_text?: string };

function toDate(pageAge: string | null | undefined): string | null {
  if (!pageAge) return null;
  const m = pageAge.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const d = new Date(pageAge);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/**
 * Claude 웹 검색으로 기관의 공식 기록을 찾는다. 인용된 근거 중 공식 누리집 것만 자료로 만든다.
 */
export async function researchOfficial(target: string, keywords: string, client?: Anthropic): Promise<{ summary: string; sources: Source[] }> {
  const key = apiKey();
  if (!key && !client) throw new ClaudeError("key");
  const c = client ?? new Anthropic({ apiKey: key });
  const model = MODEL_BY_TIER.pro;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: `기관: ${target}${keywords.trim() ? `\n관심 키워드: ${keywords.trim()}` : ""}\n최근 1~2년의 공식 기록에서 지적할 만한 문제를 찾아 주세요.` },
  ];
  const content: Block[] = [];
  for (let turn = 0; turn < 4; turn++) {
    let res;
    try {
      res = await c.beta.messages
        .stream({
          model,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: RESEARCH_SYSTEM,
          messages,
          tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 10, user_location: { type: "approximate", country: "KR", region: "Jeollanam-do", timezone: "Asia/Seoul" } }],
          output_config: { effort: "high" },
        })
        .finalMessage();
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ClaudeError("key", e);
      if (e instanceof Anthropic.APIConnectionError) throw new ClaudeError("network", e);
      throw e;
    }
    if (res.usage) recordUsage(res.model ?? model, res.usage);
    content.push(...(res.content as unknown as Block[]));
    if (res.stop_reason === "refusal") throw new ClaudeError("refusal");
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
  }

  const pageAge = new Map<string, string | null>();
  for (const b of content) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content as { url: string; page_age?: string | null }[]) pageAge.set(r.url, r.page_age ?? null);
    }
  }
  const byUrl = new Map<string, { title: string; cited: string[] }>();
  let summary = "";
  for (const b of content) {
    if (b.type !== "text") continue;
    summary += String(b.text ?? "");
    for (const ct of (b.citations as Citation[] | undefined) ?? []) {
      if (ct.type !== "web_search_result_location" || !ct.url || !isOfficialUrl(ct.url)) continue;
      const cur = byUrl.get(ct.url) ?? { title: ct.title ?? ct.url, cited: [] };
      if (ct.cited_text && !cur.cited.includes(ct.cited_text)) cur.cited.push(ct.cited_text);
      byUrl.set(ct.url, cur);
    }
  }
  const sources: Source[] = [...byUrl.entries()].map(([url, v], i) => ({
    id: i + 1, label: v.title, origin: "web", date: toDate(pageAge.get(url)), url,
    text: `${v.title}\n${v.cited.join("\n")}\n출처: ${url}`.slice(0, 8000), truncated: false,
  }));
  return { summary, sources };
}
