/** 화면에 보여 주는 남은 사용량. null이면 해당 기능을 쓸 수 없음(무료). */
export interface UsageSummary {
  plan: "free" | "paid";
  period: "day" | "month";
  pressLeft: number;
  adLeft: number | null;
  critiqueLeft: number | null;
  styleTrialsLeft: number | null;
}
