import { z } from "zod";
import { checkAdExpressions } from "./adCheck";
import { claudeJson } from "./claude";
import { maskPII } from "./privacy";
import { AD_SYSTEM, LENGTH_LABEL } from "./prompts";
import { formatSources } from "./sourceText";
import type { Draft, Length, Sentence, Source } from "./types";

export const AD_LABELS = ["[광고]", "[기획]", "[AD]"] as const;
export type AdLabel = (typeof AD_LABELS)[number];

const SentenceSchema = z.object({ text: z.string(), sourceIds: z.array(z.number().int()) });
const DraftSchema = z.object({ headline: z.string(), subhead: z.string(), lead: SentenceSchema, body: z.array(SentenceSchema), checkItems: z.array(z.string()) });

export interface AdDraftOptions {
  length: Length;
  memo?: string;
  medical: boolean;
  style?: string;
}

/** 업체 광고 원고를 기사체로 다듬는다. 표시 문구는 코드가 붙이므로 여기서는 쓰지 않는다. */
export async function writeAdDraft(sources: Source[], opts: AdDraftOptions): Promise<Draft> {
  const parts: string[] = [];
  if (opts.style?.trim()) parts.push(opts.style.trim());
  parts.push(`요청 분량: ${LENGTH_LABEL[opts.length]}`);
  if (opts.medical) parts.push("업종: 병원·의원·한의원 등 의료기관 광고");
  if (opts.memo?.trim()) parts.push(`기자 메모(강조할 점): ${opts.memo.trim()}`);
  parts.push(`[광고 원고]\n${formatSources(sources)}`);
  const raw = await claudeJson({ system: AD_SYSTEM, user: parts.join("\n\n"), schema: DraftSchema, tier: "pro" });
  const valid = new Set(sources.map((s) => s.id));
  const clean = (s: Sentence): Sentence => ({ text: maskPII(s.text.trim()), sourceIds: [...new Set(s.sourceIds.filter((id) => valid.has(id)))] });
  const draft: Draft = {
    headline: maskPII(raw.headline.trim()),
    subhead: maskPII(raw.subhead.trim()),
    lead: clean(raw.lead),
    body: raw.body.map(clean).filter((s) => s.text),
    checkItems: raw.checkItems.map((c) => maskPII(c.trim())).filter(Boolean),
  };
  const sourceText = sources.map((s) => s.text).join("\n");
  const draftText = [draft.headline, draft.subhead, draft.lead.text, ...draft.body.map((b) => b.text)].join("\n");
  const flagged = checkAdExpressions(`${sourceText}\n${draftText}`, opts.medical);
  return { ...draft, checkItems: [...flagged, ...draft.checkItems] };
}
