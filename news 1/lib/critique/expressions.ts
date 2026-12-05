/** 지적기사에서 쓰지 않는 단정·감정 수식어 (명예훼손·업무방해 예방, 작성 매뉴얼 4장). */
const BANNED = ["비리", "먹튀", "고의적 은폐", "은폐", "불법 자행", "자행", "충격", "경악", "횡령 의혹", "뒷돈", "꼼수", "철밥통", "혈세 낭비"];

export function checkCritiqueExpressions(text: string): string[] {
  const out: string[] = [];
  for (const w of BANNED) {
    if (!text.includes(w)) continue;
    if (w === "은폐" && text.includes("고의적 은폐")) continue;
    if (w === "자행" && text.includes("불법 자행")) continue;
    out.push(`확인 필요: '${w}' 표현 — 단정·감정 표현이에요. "~처분을 받았다", "~지적이 나왔다", "~우려가 제기된다"처럼 바꿔 주세요.`);
  }
  return out;
}
