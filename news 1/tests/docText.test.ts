import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { Document, Packer, Paragraph } from "docx";
import { markdownToHwpx } from "kordoc";
import { extractText } from "@/lib/docText";

const fx = (f: string) => fs.readFileSync(path.join(__dirname, "fixtures", f));

function minimalPdf(text: string | null): Buffer {
  const content = text ? `BT /F1 12 Tf 72 720 Td (${text}) Tj ET` : "";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const ok = (r: Awaited<ReturnType<typeof extractText>>) => {
  if ("error" in r) throw new Error(`unexpected error: ${r.error}`);
  return r;
};

describe("extractText", () => {
  it("HWP 본문을 읽는다", async () => {
    const r = ok(await extractText("sample.hwp", fx("sample.hwp")));
    expect(r.text).toContain("안녕하세요, 만나서 반갑습니다.");
    expect(r.text).not.toContain("**");
    expect(r.truncated).toBe(false);
  });

  it("HWP 표 안의 글자도 읽는다", async () => {
    const r = ok(await extractText("table.HWP", fx("table.hwp")));
    expect(r.text).toContain("동해물과 백두산이");
  });

  it("HWPX 본문과 표를 읽는다", async () => {
    const data = Buffer.from(await markdownToHwpx("목포수협 위판액이 1,234억원을 기록했다.\n\n| 구분 | 금액 |\n|---|---|\n| 2026 | 1234 |"));
    const r = ok(await extractText("보도자료.hwpx", data));
    expect(r.text).toContain("목포수협 위판액이 1,234억원을 기록했다.");
    expect(r.text).toContain("2026");
  });

  it("DOCX 본문을 읽는다", async () => {
    const doc = new Document({ sections: [{ children: [new Paragraph("목포시는 2일 해양관광 계획을 발표했다.")] }] });
    const r = ok(await extractText("a.docx", Buffer.from(await Packer.toBuffer(doc))));
    expect(r.text).toContain("목포시는 2일 해양관광 계획을 발표했다.");
  });

  it("PDF 본문을 읽는다", async () => {
    const r = ok(await extractText("a.pdf", minimalPdf("Mokpo press release 2026")));
    expect(r.text).toContain("Mokpo press release 2026");
  });

  it("글자가 없는 PDF는 스캔본 안내", async () => {
    expect(await extractText("scan.pdf", minimalPdf(null))).toEqual({ error: "글자가 없는 PDF(스캔본)입니다. 텍스트를 붙여넣어 주세요." });
  });

  it("깨진 HWP는 PDF로 저장 안내", async () => {
    expect(await extractText("bad.hwp", Buffer.from("not a hwp file at all"))).toEqual({
      error: "읽을 수 없는 한글 파일입니다. 한글에서 PDF로 저장해 올려 주세요.",
    });
  });

  it("미지원 형식", async () => {
    expect(await extractText("a.xlsx", Buffer.from("x"))).toEqual({ error: "지원하지 않는 파일 형식입니다 (hwp, hwpx, pdf, docx)" });
  });

  it("20,000자를 넘으면 자르고 표시한다", async () => {
    const long = "가".repeat(25000);
    const doc = new Document({ sections: [{ children: [new Paragraph(long)] }] });
    const r = ok(await extractText("long.docx", Buffer.from(await Packer.toBuffer(doc))));
    expect(r.text.length).toBe(20000);
    expect(r.truncated).toBe(true);
  });
});
