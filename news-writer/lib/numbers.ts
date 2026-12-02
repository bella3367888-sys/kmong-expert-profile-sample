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
