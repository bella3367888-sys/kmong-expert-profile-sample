import { z } from "zod";
import { claudeJson } from "./claude";
import { getDb } from "./db";
import { BadRequestError } from "./httpErrors";
import { maskPII } from "./privacy";

export interface StyleSummary {
  lead: string;
  endings: string;
  sentenceLength: string;
  phrases: string[];
  headline: string;
  quotes: string;
  other: string;
}

export interface StyleProfile {
  samples: string[];
  summary: StyleSummary | null;
}

export const MIN_SAMPLES = 3;
export const MAX_SAMPLES = 20;
const SAMPLE_CHARS = 6000;

const SummarySchema = z.object({
  lead: z.string(),
  endings: z.string(),
  sentenceLength: z.string(),
  phrases: z.array(z.string()),
  headline: z.string(),
  quotes: z.string(),
  other: z.string(),
});

const STYLE_SYSTEM = `당신은 신문 기사 문체를 분석하는 편집자입니다. 한 기자가 쓴 기사 여러 편을 읽고 그 기자의 글쓰기 형식만 정리합니다.
- lead: 리드(첫 문장)를 쓰는 방식 (예: 날짜·주체로 시작, 핵심 수치 먼저 등)
- endings: 자주 쓰는 문장 끝맺음 (예: "~했다", "~라고 밝혔다", "~할 방침이다")
- sentenceLength: 문장 길이와 문단 구성 습관
- phrases: 자주 쓰는 접속어·관용 표현 (최대 10개, 짧게)
- headline: 제목·부제를 다는 방식
- quotes: 인용문 처리 습관 (큰따옴표 위치, "~고 말했다" 등)
- other: 숫자·단위 표기, 기관명 표기 등 그 밖의 형식
기사에 나오는 사실(인물, 기관, 사건, 수치)은 요약에 절대 쓰지 않습니다. 형식만 씁니다.`;

const clip = (s: string) => s.trim().slice(0, SAMPLE_CHARS);

export function getStyle(userId: string): StyleProfile | null {
  const r = getDb().prepare("SELECT samples_json, summary_json FROM style_profiles WHERE user_id = ?").get(userId) as
    | { samples_json: string; summary_json: string | null }
    | undefined;
  if (!r) return null;
  return { samples: JSON.parse(r.samples_json) as string[], summary: r.summary_json ? (JSON.parse(r.summary_json) as StyleSummary) : null };
}

export function saveStyle(userId: string, p: Partial<StyleProfile>): StyleProfile {
  const cur = getStyle(userId) ?? { samples: [], summary: null };
  const next: StyleProfile = {
    samples: (p.samples ?? cur.samples).map(clip).filter(Boolean).slice(0, MAX_SAMPLES),
    summary: p.summary !== undefined ? p.summary : cur.summary,
  };
  getDb()
    .prepare(
      `INSERT INTO style_profiles (user_id, samples_json, summary_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET samples_json = excluded.samples_json, summary_json = excluded.summary_json, updated_at = excluded.updated_at`,
    )
    .run(userId, JSON.stringify(next.samples), next.summary ? JSON.stringify(next.summary) : null, new Date().toISOString());
  return next;
}

export function hasStyle(p: StyleProfile | null): p is StyleProfile {
  return Boolean(p && (p.summary || p.samples.length));
}

/** 내 기사 샘플에서 문체 요약을 만든다 (유료 모델). */
export async function analyzeStyle(samples: string[]): Promise<StyleSummary> {
  const list = samples.map(clip).filter(Boolean);
  if (list.length < MIN_SAMPLES) throw new BadRequestError(`내 기사를 ${MIN_SAMPLES}편 이상 넣어 주세요.`);
  const user = list.slice(0, MAX_SAMPLES).map((s, i) => `--- 기사 ${i + 1} ---\n${maskPII(s)}`).join("\n\n");
  return claudeJson({ system: STYLE_SYSTEM, user, schema: SummarySchema, tier: "pro" });
}

/** 초안 프롬프트 맨 앞에 넣는 문체 블록: 요약 + 대표 예문 3편. */
export function styleBlock(p: StyleProfile): string {
  const lines = ["<내문체>", "아래는 이 기자의 글쓰기 형식이에요. 형식만 따르고, 예문 속 사실(인물·기관·수치·사건)은 절대 가져오지 마세요."];
  const s = p.summary;
  if (s) {
    lines.push(
      `- 리드: ${s.lead}`, `- 끝맺음: ${s.endings}`, `- 문장 길이·문단: ${s.sentenceLength}`, `- 자주 쓰는 표현: ${s.phrases.join(", ")}`,
      `- 제목: ${s.headline}`, `- 인용: ${s.quotes}`, ...(s.other ? [`- 그 밖에: ${s.other}`] : []),
    );
  }
  p.samples.slice(0, 3).forEach((ex, i) => lines.push(`--- 예문 ${i + 1} ---`, maskPII(ex)));
  lines.push("</내문체>");
  return lines.join("\n");
}
