import { z } from "zod";
import { claudeJson } from "./claude";
import { maskPII } from "./privacy";
import { LENGTH_LABEL, PRESS_SYSTEM } from "./prompts";
import { formatSources } from "./sourceText";
import type { Draft, Length, Sentence, Source } from "./types";

const SentenceSchema = z.object({ text: z.string(), sourceIds: z.array(z.number().int()) });
const DraftSchema = z.object({
  headline: z.string(),
  subhead: z.string(),
  lead: SentenceSchema,
  body: z.array(SentenceSchema),
  checkItems: z.array(z.string()),
});

const LENGTH_RANGE: Record<Length, [number, number]> = { short: [3, 5], normal: [8, 12], long: [15, Infinity] };

export interface PressDraftOptions {
  length: Length;
  agencyName: string | null;
  memo?: string;
  /** basic(무료) 또는 pro(유료) */
  tier: "basic" | "pro";
  /** 내 문체 블록 (lib/style.ts의 styleBlock 결과) */
  style?: string;
}

function buildUser(sources: Source[], opts: PressDraftOptions): string {
  const parts: string[] = [];
  if (opts.style?.trim()) parts.push(opts.style.trim());
  parts.push(`요청 분량: ${LENGTH_LABEL[opts.length]}`);
  if (opts.agencyName) parts.push(`출입처: ${opts.agencyName}`);
  if (opts.memo?.trim()) parts.push(`기자 메모: ${opts.memo.trim()}`);
  parts.push(`[자료]\n${formatSources(sources)}`);
  return parts.join("\n\n");
}

export async function writePressDraft(sources: Source[], opts: PressDraftOptions): Promise<Draft> {
  const raw = await claudeJson({
    system: PRESS_SYSTEM,
    user: buildUser(sources, opts),
    schema: DraftSchema,
    tier: opts.tier,
  });
  const valid = new Set(sources.map((s) => s.id));
  const clean = (s: Sentence): Sentence => ({
    text: maskPII(s.text.trim()),
    sourceIds: [...new Set(s.sourceIds.filter((id) => valid.has(id)))],
  });
  const body = raw.body.map(clean).filter((s) => s.text.length > 0);
  const checkItems = raw.checkItems.map((c) => maskPII(c.trim())).filter(Boolean);
  const [min, max] = LENGTH_RANGE[opts.length];
  if (body.length < min - 1 || body.length > max + 2) checkItems.push("요청 분량과 다릅니다");
  return {
    headline: maskPII(raw.headline.trim()),
    subhead: maskPII(raw.subhead.trim()),
    lead: clean(raw.lead),
    body,
    checkItems,
  };
}
