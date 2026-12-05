import { describe, it, expect } from "vitest";
import { missingNumber, koreanAmounts } from "@/lib/numbers";

describe("한국식 금액 표기를 같은 값으로 본다", () => {
  it("값 계산", () => {
    expect(koreanAmounts("59억3천만원").map((a) => a.value)).toEqual([5_930_000_000]);
    expect(koreanAmounts("59.3억 원").map((a) => a.value)).toEqual([5_930_000_000]);
    expect(koreanAmounts("1천651명").map((a) => a.value)).toEqual([1651]);
    expect(koreanAmounts("10조2천292억원").map((a) => a.value)).toEqual([10_229_200_000_000]);
    expect(koreanAmounts("2만5천원").map((a) => a.value)).toEqual([25_000]);
  });

  it("원문 59.3억 원 ↔ 기사 59억3천만원은 같은 금액", () => {
    expect(missingNumber("국비 59억3천만원을 확보했다.", ["총 7건 59.3억 원 성과"])).toBeNull();
    expect(missingNumber("1천651명이 참여했다.", ["참여 인원 1,651명"])).toBeNull();
    expect(missingNumber("2만5천원을 지원한다.", ["25,000원 지원"])).toBeNull();
    expect(missingNumber("25억5천만원", ["25.5억 원"])).toBeNull();
  });

  it("다른 금액·없는 숫자는 잡는다", () => {
    expect(missingNumber("국비 60억원을 확보했다.", ["59.3억 원"])).toBe("60억");
    expect(missingNumber("총 99건이다.", ["총 7건"])).toBe("99");
    expect(missingNumber("12.5% 늘었다.", ["12.4% 증가"])).toBe("12.5");
  });

  it("예전 방식(그대로 같은 숫자)도 통과", () => {
    expect(missingNumber("위판액 1,234억원", ["위판액 1234억원"])).toBeNull();
    expect(missingNumber("지난 4일", ["12월 4일"])).toBeNull();
  });
});
