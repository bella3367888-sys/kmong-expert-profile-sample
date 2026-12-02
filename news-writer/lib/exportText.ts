import { formatArticleText, sentenceText } from "./formatText";
import { getSettings } from "./settings";
import type { Article } from "./types";

export { sentenceText };

export function draftToText(a: Article, opts: { withMarks: boolean }): string {
  return formatArticleText(a, { withMarks: opts.withMarks, byline: getSettings().byline });
}

export function exportFileName(a: Article, ext: "docx" | "txt"): string {
  const base = (a.draft?.headline || a.title || "기사").replace(/[\\/:*?"<>|\n\r]+/g, " ").trim().slice(0, 60);
  const date = a.createdAt.slice(0, 10).replace(/-/g, "");
  return `${base}_${date}.${ext}`;
}
