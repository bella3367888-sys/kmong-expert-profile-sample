import { numbersIn } from "./numbers";

const PARTICLE = /(으로|에서|에게|까지|부터|이다|했다|됐다|하는|이며|은|는|이|가|을|를|의|에|로|와|과|도|만)$/;

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 기사 문장에서 원문에 표시할 단서(숫자, 따옴표 인용, 3글자 이상 낱말)를 정규식 조각으로 만든다. */
export function highlightPatterns(sentence: string): string[] {
  const pats: string[] = [];
  for (const n of numbersIn(sentence)) {
    const [int, dec] = n.split(".");
    const digits = int.split("").map(escape).join(",?");
    pats.push(dec ? `${digits}\\.${dec}` : `(?<![\\d,])${digits}(?![\\d])`);
  }
  for (const m of sentence.matchAll(/["“]([^"”]{4,})["”]/g)) pats.push(escape(m[1].trim()));
  for (const w of sentence.split(/[\s,.·()'"“”‘’]+/)) {
    const core = w.replace(PARTICLE, "");
    if (core.length >= 3 && !/^\d/.test(core)) pats.push(escape(core));
  }
  return [...new Set(pats)];
}

export function splitHighlights(text: string, patterns: string[]): { text: string; hit: boolean }[] {
  if (!patterns.length) return [{ text, hit: false }];
  const re = new RegExp(patterns.join("|"), "g");
  const out: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    if (m.index! > last) out.push({ text: text.slice(last, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
