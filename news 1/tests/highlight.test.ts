import { describe, it, expect } from "vitest";
import { highlightPatterns, splitHighlights } from "@/lib/highlight";

describe("highlight", () => {
  it("쉼표 표기가 달라도 숫자를 표시한다", () => {
    const parts = splitHighlights("위판액은 1234억원이다", highlightPatterns("위판액이 1,234억원을 기록했다."));
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toContain("1234");
  });
  it("조사를 떼고 낱말을 찾는다", () => {
    const parts = splitHighlights("목포수협 조합장은 말했다", highlightPatterns("목포수협은 밝혔다."));
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(["목포수협"]);
  });
  it("단서가 없으면 그대로", () => {
    expect(splitHighlights("원문", highlightPatterns("가 나"))).toEqual([{ text: "원문", hit: false }]);
  });
});
