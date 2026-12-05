/** 문장 속 숫자를 비교용으로 정규화해 뽑는다 (쉼표·앞자리 0·소수점 끝 0 제거). */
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

const UNIT: Record<string, number> = { 조: 1e12, 억: 1e8, 천만: 1e7, 백만: 1e6, 십만: 1e5, 만: 1e4, 천: 1e3, 백: 1e2 };
const TOKEN = /(\d[\d,]*(?:\.\d+)?)(\s*(?:조|억|천만|백만|십만|만|천|백))?/g;

export interface Amount {
  raw: string;
  value: number;
  /** 단위(억·만 등)가 붙은 금액인가 */
  hasUnit: boolean;
  nums: string[];
}

const norm = (n: string) => {
  let s = n.replace(/,/g, "");
  if (s.includes(".")) s = s.replace(/\.?0+$/, "");
  return s.replace(/^0+(?=\d)/, "");
};

/** "59억3천만원", "59.3억", "1천651명", "2만5천원"을 숫자 값으로 묶는다. 단위 없는 숫자도 하나씩 돌려준다. */
export function koreanAmounts(text: string): Amount[] {
  const toks = [...text.matchAll(TOKEN)].map((m) => ({ num: m[1], unit: (m[2] ?? "").trim(), start: m.index!, end: m.index! + m[0].length }));
  const groups: (typeof toks)[] = [];
  for (const t of toks) {
    const g = groups.at(-1);
    const prev = g?.at(-1);
    const gap = prev ? text.slice(prev.end, t.start) : null;
    const joins = prev && prev.unit && gap !== null && (t.unit ? /^\s*$/.test(gap) : gap === "");
    if (joins) g!.push(t);
    else groups.push([t]);
  }
  return groups.map((g) => {
    let total = 0;
    let section = 0;
    for (const t of g) {
      const n = Number(t.num.replace(/,/g, ""));
      if (!t.unit) section += n;
      else if (t.unit === "천" || t.unit === "백") section += n * UNIT[t.unit];
      else if (t.unit === "만" || t.unit === "억" || t.unit === "조") {
        total += (section + n) * UNIT[t.unit];
        section = 0;
      } else total += n * UNIT[t.unit];
    }
    total += section;
    return { raw: text.slice(g[0].start, g.at(-1)!.end), value: Math.round(total * 100) / 100, hasUnit: g.some((t) => t.unit), nums: g.map((t) => norm(t.num)) };
  });
}

/** 문장 속 숫자 중 원문에 없는 것을 하나 돌려준다. 같은 금액의 다른 표기(59.3억 ↔ 59억3천만)는 같은 것으로 본다. */
export function missingNumber(sentence: string, sources: string[]): string | null {
  const plain = new Set<string>();
  const values = new Set<string>();
  for (const s of sources) {
    numbersIn(s).forEach((n) => plain.add(n));
    koreanAmounts(s).forEach((a) => values.add(String(a.value)));
  }
  for (const a of koreanAmounts(sentence)) {
    if (values.has(String(a.value))) continue;
    if (a.nums.every((n) => plain.has(n))) continue;
    return a.hasUnit ? a.raw.replace(/\s+/g, "") : a.nums[0];
  }
  return null;
}
