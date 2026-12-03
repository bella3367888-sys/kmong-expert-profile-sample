import { parse as kordocParse } from "kordoc";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

export const MAX_CHARS = 20000;

export type ExtractResult = { text: string; truncated: boolean } | { error: string };

const ERR_HWP = "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요.";
const ERR_SCAN = "글자가 없는 PDF(스캔본)입니다. 텍스트를 붙여넣어 주세요.";
const ERR_PDF = "PDF 파일을 읽지 못했습니다. 텍스트를 붙여넣어 주세요.";
const ERR_DOCX = "워드 파일을 읽지 못했습니다. 텍스트를 붙여넣어 주세요.";
const ERR_TYPE = "지원하지 않는 파일 형식입니다 (hwp, hwpx, pdf, docx)";

/** kordoc 마크다운에서 강조·제목·그림 표시를 걷어 내고 표는 남긴다. */
function stripMarkdown(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*\*|\*\*|\*)(?=\S)([^*]*?\S)\1/g, "$2")
    .replace(/\*{2,}/g, "");
}

function finish(raw: string): { text: string; truncated: boolean } {
  const text = raw
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > MAX_CHARS ? { text: text.slice(0, MAX_CHARS), truncated: true } : { text, truncated: false };
}

function toArrayBuffer(b: Buffer): ArrayBuffer {
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

export async function extractText(fileName: string, data: Buffer): Promise<ExtractResult> {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  try {
    if (ext === "hwp" || ext === "hwpx") {
      const r = await kordocParse(toArrayBuffer(data));
      if (!r.success || !r.markdown?.trim()) return { error: ERR_HWP };
      return finish(stripMarkdown(r.markdown));
    }
    if (ext === "pdf") {
      const parser = new PDFParse({ data: new Uint8Array(data) });
      try {
        const r = await parser.getText();
        const text = r.text.replace(/--\s*\d+\s*of\s*\d+\s*--/g, "");
        if (!text.trim()) return { error: ERR_SCAN };
        return finish(text);
      } finally {
        await parser.destroy().catch(() => {});
      }
    }
    if (ext === "docx") {
      const r = await mammoth.extractRawText({ buffer: data });
      return finish(r.value);
    }
  } catch {
    if (ext === "pdf") return { error: ERR_PDF };
    if (ext === "docx") return { error: ERR_DOCX };
    return { error: ERR_HWP };
  }
  return { error: ERR_TYPE };
}
