import { z } from "zod";
import { claudeJson } from "../claude";
import { ISSUES_SYSTEM } from "../prompts";
import { formatSources } from "../sourceText";
import type { Source } from "../types";

export interface Issue {
  title: string;
  summary: string;
  sourceIds: number[];
  kinds: string[];
  latest: string | null;
}

const Schema = z.object({ issues: z.array(z.object({ title: z.string(), summary: z.string(), sourceIds: z.array(z.number().int()) })) });

/** 근거가 2건 이상인 지적 사안 후보를 최대 5개. */
export async function findIssues(sources: Source[], minSources = 2): Promise<Issue[]> {
  if (!sources.length) return [];
  const raw = await claudeJson({ system: ISSUES_SYSTEM, user: `[자료]\n${formatSources(sources)}`, schema: Schema, tier: "pro" });
  const byId = new Map(sources.map((s) => [s.id, s]));
  return raw.issues
    .map((i) => ({ ...i, sourceIds: [...new Set(i.sourceIds.filter((id) => byId.has(id)))] }))
    .filter((i) => i.sourceIds.length >= minSources)
    .slice(0, 5)
    .map((i) => {
      const cited = i.sourceIds.map((id) => byId.get(id)!);
      const dates = cited.map((s) => s.date).filter((d): d is string => Boolean(d)).sort();
      const kinds = [...new Set(cited.map((s) => s.label.match(/^\[([^\]]+)\]/)?.[1] ?? "자료"))];
      return { title: i.title.trim(), summary: i.summary.trim(), sourceIds: i.sourceIds, kinds, latest: dates.at(-1) ?? null };
    });
}
