import { z } from "zod";
import { claudeJson } from "./claude";
import { VERIFY_SYSTEM } from "./prompts";
import { maskPII } from "./privacy";
import type { Draft, Sentence, Source } from "./types";

export function numbersIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    let n = m[0].replace(/,/g, "");
    if (n.includes(".")) n = n.replace(/\.?0+$/, "");
    n = n.replace(/^0+(?=\d)/, "");
    out.push(n);
  }
  return out;
}

function sourceNumbers(ids: number[], sources: Source[]): Set<string> {
  const set = new Set<string>();
  for (const s of sources) if (ids.includes(s.id)) numbersIn(s.text).forEach((n) => set.add(n));
  return set;
}

export function precheck(s: Sentence, sources: Source[]): Sentence | null {
  if (s.sourceIds.length === 0) return { ...s, status: "unsupported", note: "출처 없음" };
  const known = sourceNumbers(s.sourceIds, sources);
  const missing = numbersIn(s.text).find((n) => !known.has(n));
  if (missing) return { ...s, status: "unsupported", note: `출처에 없는 수치: ${missing}` };
  return null;
}

const ResultSchema = z.object({
  results: z.array(z.object({ index: z.number().int(), status: z.enum(["ok", "partial", "unsupported"]), note: z.string() })),
});

export async function verifyDraft(draft: Draft, sources: Source[]): Promise<Draft> {
  const sentences: Sentence[] = [draft.lead, ...draft.body].map(({ text, sourceIds }) => ({ text, sourceIds }));
  const checked: Sentence[] = sentences.map((s) => precheck(s, sources) ?? s);
  const pending = checked.map((s, i) => ({ s, i })).filter(({ s }) => !s.status);

  if (pending.length) {
    const byId = new Map(sources.map((s) => [s.id, s]));
    const usedIds = [...new Set(pending.flatMap(({ s }) => s.sourceIds))];
    const user = [
      "[자료]",
      ...usedIds.map((id) => `[자료 ${id}] ${byId.get(id)?.label ?? ""}\n${maskPII(byId.get(id)?.text ?? "")}`),
      "",
      "[판정할 문장]",
      ...pending.map(({ s, i }) => `index ${i} (인용: ${s.sourceIds.map((id) => `자료 ${id}`).join(", ")}): ${s.text}`),
    ].join("\n");
    const { results } = await claudeJson({ system: VERIFY_SYSTEM, user, schema: ResultSchema, effort: "high" });
    const byIndex = new Map(results.map((r) => [r.index, r]));
    for (const { i } of pending) {
      const r = byIndex.get(i);
      checked[i] = r
        ? { ...checked[i], status: r.status, ...(r.note ? { note: r.note } : {}) }
        : { ...checked[i], status: "partial", note: "검증 결과 없음" };
    }
  }

  const allNumbers = sourceNumbers(sources.map((s) => s.id), sources);
  const checkItems = draft.checkItems.filter((c) => !c.startsWith("제목에 출처에 없는 수치") && !c.startsWith("부제에 출처에 없는 수치"));
  for (const [label, text] of [["제목", draft.headline], ["부제", draft.subhead]] as const) {
    const missing = numbersIn(text).find((n) => !allNumbers.has(n));
    if (missing) checkItems.push(`${label}에 출처에 없는 수치: ${missing}`);
  }

  const [lead, ...body] = checked;
  return { ...draft, lead, body, checkItems };
}
