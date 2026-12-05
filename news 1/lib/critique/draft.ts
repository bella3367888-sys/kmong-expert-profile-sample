import { z } from "zod";
import { claudeJson } from "../claude";
import { maskPII } from "../privacy";
import { CRITIQUE_SYSTEM, LENGTH_LABEL } from "../prompts";
import { formatSources } from "../sourceText";
import { checkCritiqueExpressions } from "./expressions";
import type { Draft, Length, Sentence, Source } from "../types";
import type { Issue } from "./issues";

const SentenceSchema = z.object({ text: z.string(), sourceIds: z.array(z.number().int()) });
const Schema = z.object({
  headline: z.string(), subhead: z.string(), lead: SentenceSchema, body: z.array(SentenceSchema), checkItems: z.array(z.string()),
  agencyQuestions: z.array(z.string()), followUps: z.array(z.string()),
});

export async function writeCritiqueDraft(sources: Source[], issue: Issue, opts: { length: Length; style?: string }): Promise<Draft> {
  const parts: string[] = [];
  if (opts.style?.trim()) parts.push(opts.style.trim());
  parts.push(`요청 분량: ${LENGTH_LABEL[opts.length]}`);
  parts.push(`[기자가 고른 사안]\n${issue.title}\n${issue.summary}\n(주요 근거: ${issue.sourceIds.map((id) => `자료 ${id}`).join(", ")})`);
  parts.push(`[자료]\n${formatSources(sources)}`);
  const raw = await claudeJson({ system: CRITIQUE_SYSTEM, user: parts.join("\n\n"), schema: Schema, tier: "pro" });
  const valid = new Set(sources.map((s) => s.id));
  const clean = (s: Sentence): Sentence => ({ text: maskPII(s.text.trim()), sourceIds: [...new Set(s.sourceIds.filter((id) => valid.has(id)))] });
  const list = (xs: string[]) => xs.map((x) => maskPII(x.trim())).filter(Boolean);
  return {
    headline: maskPII(raw.headline.trim()), subhead: maskPII(raw.subhead.trim()), lead: clean(raw.lead),
    body: raw.body.map(clean).filter((s) => s.text),
    checkItems: [...checkCritiqueExpressions([raw.headline, raw.subhead, raw.lead.text, ...raw.body.map((b) => b.text)].join("\n")), ...list(raw.checkItems)],
    agencyQuestions: list(raw.agencyQuestions), followUps: list(raw.followUps),
  };
}
