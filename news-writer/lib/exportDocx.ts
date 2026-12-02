import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { sentenceText } from "./exportText";
import { maskPII } from "./privacy";
import { getSettings } from "./settings";
import type { Article, Sentence } from "./types";

function runs(sentences: Sentence[]): TextRun[] {
  return sentences.map(
    (s) => new TextRun({ text: `${sentenceText(s, true)} `, ...(s.status === "unsupported" ? { highlight: "yellow" } : {}) }),
  );
}

/** 검토용 워드 파일: 출처 번호·검증 표시·확인 사항·출처 목록 포함, ⚠ 문장은 노란 형광. */
export async function draftToDocx(a: Article): Promise<Buffer> {
  const d = a.draft;
  const children: Paragraph[] = [];
  if (d) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(maskPII(d.headline))] }));
    if (d.subhead.trim()) children.push(new Paragraph({ children: [new TextRun({ text: maskPII(d.subhead), italics: true })] }));
    children.push(new Paragraph({ children: runs([d.lead]).map((r) => r), spacing: { before: 200 } }));
    children.push(new Paragraph({ children: runs(d.body) }));
    const byline = getSettings().byline.trim();
    if (byline) children.push(new Paragraph({ children: [new TextRun(`${byline} 기자`)], spacing: { before: 200 } }));
    if (d.checkItems.length) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("확인 필요")] }));
      d.checkItems.forEach((c) => children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun(maskPII(c))] })));
    }
  }
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("출처 목록")] }));
  a.sources.forEach((s) => children.push(new Paragraph({ children: [new TextRun(`[${s.id}] ${s.label}${s.date ? ` (${s.date})` : ""}`)] })));
  return Buffer.from(await Packer.toBuffer(new Document({ sections: [{ children }] })));
}
