import { describe, it, expect } from "vitest";
import { maskPII } from "@/lib/privacy";

describe("maskPII", () => {
  it("지역번호 전화번호를 가린다", () => {
    expect(maskPII("담당 김OO 061-270-1234")).toBe("담당 김OO [전화번호]");
  });
  it("점으로 구분한 휴대폰 번호를 가린다", () => {
    expect(maskPII("010.1234.5678")).toBe("[전화번호]");
  });
  it("괄호형 지역번호를 가린다", () => {
    expect(maskPII("061)270-1234")).toBe("[전화번호]");
  });
  it("이메일을 가린다", () => {
    expect(maskPII("문의 press@mokpo.go.kr")).toBe("문의 [이메일]");
  });
  it("주민번호를 가린다", () => {
    expect(maskPII("900101-1234567")).toBe("[주민번호]");
  });
  it("날짜와 금액은 그대로 둔다", () => {
    expect(maskPII("위판액 1,234억원, 2026-12-02")).toBe("위판액 1,234억원, 2026-12-02");
  });
  it("119 같은 짧은 번호는 그대로 둔다", () => {
    expect(maskPII("119 신고 후 15분")).toBe("119 신고 후 15분");
  });
});

describe("maskPII 연도 범위", () => {
  it("연도 범위는 전화번호로 가리지 않는다", () => {
    expect(maskPII("1990-2020년 자료")).toBe("1990-2020년 자료");
  });
  it("대표번호는 가린다", () => {
    expect(maskPII("콜센터 1588-1234")).toBe("콜센터 [전화번호]");
    expect(maskPII("1644-0000")).toBe("[전화번호]");
  });
});
