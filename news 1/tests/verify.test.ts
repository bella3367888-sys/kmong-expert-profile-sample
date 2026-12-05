import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Draft, Source } from "@/lib/types";

const claudeJson = vi.fn();
vi.mock("@/lib/claude", () => ({ claudeJson: (...a: unknown[]) => claudeJson(...a) }));
const { numbersIn, precheck, verifyDraft } = await import("@/lib/verify");

const src = (id: number, text: string): Source => ({ id, label: `자료${id}`, origin: "upload", date: null, text, truncated: false });

describe("numbersIn", () => {
  it("쉼표를 빼고 숫자를 뽑는다", () => {
    expect(numbersIn("위판액 1,234억원, 전년 대비 12.5% 증가")).toEqual(["1234", "12.5"]);
  });
  it("앞자리 0을 없앤다", () => {
    expect(numbersIn("2026-12-02")).toEqual(["2026", "12", "2"]);
  });
  it("숫자가 없으면 빈 배열", () => {
    expect(numbersIn("행사가 열렸다.")).toEqual([]);
  });
});

describe("precheck", () => {
  it("출처 없는 문장", () => {
    expect(precheck({ text: "행사가 열렸다.", sourceIds: [] }, [])).toMatchObject({ status: "unsupported", note: "출처 없음" });
  });
  it("바뀐 금액", () => {
    expect(precheck({ text: "위판액은 1,243억원이다.", sourceIds: [1] }, [src(1, "위판액 1,234억원")])?.note).toBe("출처에 없는 수치: 1,243억");
  });
  it("바뀐 비율", () => {
    expect(precheck({ text: "21% 늘었다.", sourceIds: [1] }, [src(1, "12% 증가")])?.status).toBe("unsupported");
  });
  it("쉼표 표기만 다른 숫자는 통과", () => {
    expect(precheck({ text: "1,234억원을 기록했다.", sourceIds: [1] }, [src(1, "1234억원")])).toBeNull();
  });
  it("인용하지 않은 자료의 숫자로는 통과하지 않는다", () => {
    expect(precheck({ text: "50명이 참석했다.", sourceIds: [1] }, [src(1, "참석"), src(2, "50명")])?.status).toBe("unsupported");
  });
});

describe("verifyDraft", () => {
  const draft: Draft = {
    headline: "위판액 1,234억",
    subhead: "역대 최고",
    lead: { text: "위판액이 1,234억원을 기록했다.", sourceIds: [1] },
    body: [
      { text: "역대 최고 실적이다.", sourceIds: [1] },
      { text: "전년보다 30% 늘었다.", sourceIds: [1] },
      { text: "조합원은 기뻐했다.", sourceIds: [1] },
    ],
    checkItems: [],
  };
  const sources = [src(1, "위판액 1,234억원 역대 최고, 전년 대비 12% 증가")];

  beforeEach(() => claudeJson.mockReset());

  it("숫자 검사에서 걸린 문장은 AI에 보내지 않고, 판정 누락은 partial", async () => {
    claudeJson.mockResolvedValue({ results: [{ index: 0, status: "ok", note: "" }, { index: 1, status: "ok", note: "" }] });
    const out = await verifyDraft(draft, sources);
    const sent = claudeJson.mock.calls[0][0].user as string;
    expect(sent).not.toContain("30% 늘었다");
    expect(out.lead.status).toBe("ok");
    expect(out.body[0].status).toBe("ok");
    expect(out.body[1]).toMatchObject({ status: "unsupported", note: "출처에 없는 수치: 30" });
    expect(out.body[2]).toMatchObject({ status: "partial", note: "검증 결과 없음" });
    expect(claudeJson.mock.calls[0][0].tier).toBe("verify");
  });

  it("제목 수치가 출처에 없으면 확인 항목에 추가", async () => {
    claudeJson.mockResolvedValue({ results: [] });
    const out = await verifyDraft({ ...draft, headline: "위판액 1,500억" }, sources);
    expect(out.checkItems).toContain("제목에 출처에 없는 수치: 1,500억");
  });

  it("모든 문장이 숫자 검사에서 걸리면 AI를 부르지 않는다", async () => {
    const d: Draft = { ...draft, lead: { text: "99건", sourceIds: [1] }, body: [] };
    await verifyDraft(d, sources);
    expect(claudeJson).not.toHaveBeenCalled();
  });
});
