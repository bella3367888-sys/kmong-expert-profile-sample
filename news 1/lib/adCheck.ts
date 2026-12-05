/** 광고에서 근거 없이 쓰면 문제가 되는 최상급·단정 표현 */
const GENERAL = ["최고", "최초", "유일", "1위", "100%", "완벽", "보장", "무조건", "부작용 없", "최저가", "국내 최대", "세계 최초"];
/** 의료광고 규정상 확인이 필요한 표현 */
const MEDICAL = ["치료 효과", "완치", "전후", "체험", "후기", "통증 없", "재발 없", "효과 입증", "특효", "100% 안전"];

/** 법률 판단이 아니라 기자가 확인할 목록이다. */
export function checkAdExpressions(text: string, medical: boolean): string[] {
  const words = medical ? [...GENERAL, ...MEDICAL] : GENERAL;
  const out: string[] = [];
  for (const w of words) {
    if (text.includes(w)) out.push(`확인 필요: '${w}' 표현 — ${MEDICAL.includes(w) ? "의료광고 규정에 걸릴 수 있어요" : "근거가 없으면 쓰지 않는 게 안전해요"}`);
  }
  return out;
}
