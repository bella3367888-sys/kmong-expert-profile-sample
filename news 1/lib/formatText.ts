import { maskPII } from "./privacy";
import type { Article, Sentence } from "./types";

const MARK = { ok: "✓", partial: "△", unsupported: "⚠" } as const;

export function sentenceText(s: Sentence, withMarks: boolean): string {
  const text = maskPII(s.text);
  if (!withMarks) return text;
  const ids = s.sourceIds.map((id) => `[${id}]`).join("");
  const mark = s.status ? ` ${MARK[s.status]}${s.note ? `(${s.note})` : ""}` : "";
  return `${text}${ids}${mark}`;
}

/** 제목 줄. 홍보기사는 표시 문구("[광고]" 등)를 앞에 붙인다. */
export function titleLine(a: Article): string {
  const h = maskPII(a.draft?.headline ?? "");
  return a.kind === "ad" && a.label ? `${a.label} ${h}` : h;
}

/** 송고용(withMarks false) 또는 검토용 텍스트. 화면(복사)과 서버(내보내기)가 함께 쓴다. */
export function formatArticleText(a: Article, opts: { withMarks: boolean; byline: string }): string {
  const d = a.draft;
  if (!d) return "";
  const lines: string[] = [titleLine(a)];
  if (d.subhead.trim()) lines.push(`- ${maskPII(d.subhead)}`);
  lines.push("", sentenceText(d.lead, opts.withMarks), d.body.map((s) => sentenceText(s, opts.withMarks)).join(" "));
  if (opts.byline.trim()) lines.push("", `${opts.byline.trim()} 기자`);
  if (opts.withMarks) {
    if (d.checkItems.length) lines.push("", "확인 필요", ...d.checkItems.map((c) => `- ${maskPII(c)}`));
    lines.push("", "출처 목록", ...a.sources.map((s) => `[${s.id}] ${s.label}${s.date ? ` (${s.date})` : ""}`));
  }
  return lines.join("\n");
}
