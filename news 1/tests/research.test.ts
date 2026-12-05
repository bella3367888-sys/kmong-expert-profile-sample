import { describe, it, expect, beforeEach, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { useTempData, req, makeUser } from "./helpers";
useTempData();
process.env.ANTHROPIC_API_KEY = "sk-test";

const claudeJson = vi.fn();
vi.mock("@/lib/claude", async (orig) => ({ ...(await orig<typeof import("@/lib/claude")>()), claudeJson: (...a: unknown[]) => claudeJson(...a) }));

const store = await import("@/lib/store");
const { researchOfficial, isOfficialUrl } = await import("@/lib/critique/research");
const autoRoute = await import("@/app/api/critique/auto/route");

const cite = (url: string, title: string, cited: string) => ({ type: "web_search_result_location", url, title, cited_text: cited, encrypted_index: "x" });

function fakeClient(responses: unknown[]) {
  const calls: Record<string, unknown>[] = [];
  let i = 0;
  const client = { beta: { messages: { stream: (p: Record<string, unknown>) => { calls.push(JSON.parse(JSON.stringify(p))); const r = responses[i++]; return { finalMessage: async () => r }; } } } };
  return { client: client as unknown as Anthropic, calls };
}

const researchReply = {
  stop_reason: "end_turn", model: "claude-opus-5-5", usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 2 } },
  content: [
    { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "목포수협 제재내용 공시" } },
    { type: "web_search_tool_result", tool_use_id: "s1", content: [
      { type: "web_search_result", url: "https://www.suhyup.co.kr/sanction/1", title: "조합 제재내용 공시", page_age: "2026-07-14", encrypted_content: "e" },
      { type: "web_search_result", url: "https://news.example.com/a", title: "언론 기사", page_age: null, encrypted_content: "e" },
    ] },
    { type: "text", text: "목포수협 직원 4명이 경고를 받았다.", citations: [cite("https://www.suhyup.co.kr/sanction/1", "조합 제재내용 공시", "목포수협 직원 4명 경고, 외부감정평가 전산 의뢰 부적정")] },
    { type: "text", text: "언론 보도도 있다.", citations: [cite("https://news.example.com/a", "언론 기사", "보도 내용")] },
    { type: "text", text: "국감에서 연체율이 지적됐다.", citations: [cite("https://likms.assembly.go.kr/record/1", "국정감사 회의록", "일선수협 연체율 7.1%")] },
  ],
};

describe("공식 기록 찾기", () => {
  it("공식 기관 주소만 인정한다", () => {
    expect(isOfficialUrl("https://www.suhyup.co.kr/x")).toBe(true);
    expect(isOfficialUrl("https://likms.assembly.go.kr/x")).toBe(true);
    expect(isOfficialUrl("https://www.mokpo.go.kr/x")).toBe(true);
    expect(isOfficialUrl("https://news.example.com/a")).toBe(false);
    expect(isOfficialUrl("https://blog.naver.com/a")).toBe(false);
    expect(isOfficialUrl("https://evil.go.kr.example.com/a")).toBe(false);
    for (const u of ["https://isealove.suhyup.co.kr/x", "https://www.hira.or.kr/x", "https://www.fss.or.kr/x", "https://www.kfcc.co.kr/x", "https://www.kosha.or.kr/x", "https://www.law.go.kr/x", "https://www.nhis.or.kr/x"]) expect(isOfficialUrl(u), u).toBe(true);
    expect(isOfficialUrl("https://www.bigkinds.or.kr/x")).toBe(false);
  });

  it("웹 검색으로 찾은 근거 중 공식 기록만 자료로 만든다 (언론 기사는 뺀다)", async () => {
    const { client, calls } = fakeClient([researchReply]);
    const r = await researchOfficial("목포수협", "", client);
    expect(r.sources.map((s) => s.url)).toEqual(["https://www.suhyup.co.kr/sanction/1", "https://likms.assembly.go.kr/record/1"]);
    expect(r.sources[0]).toMatchObject({ id: 1, label: "조합 제재내용 공시", date: "2026-07-14", origin: "web" });
    expect(r.sources[0].text).toContain("외부감정평가 전산 의뢰 부적정");
    expect(calls[0]).toMatchObject({ model: "claude-opus-5-5" });
    expect(JSON.stringify(calls[0].tools)).toContain("web_search_20260209");
    expect(String(calls[0].system)).toContain("언론");
    for (const site of ["bai.go.kr", "lofin365.go.kr", "g2b.go.kr", "open.go.kr", "fss.or.kr", "hira.or.kr", "acrc.go.kr", "제재내용 공시", "행정처분"]) expect(String(calls[0].system), site).toContain(site);
  });

  it("검색이 길어져 멈추면(pause_turn) 이어서 요청한다", async () => {
    const paused = { stop_reason: "pause_turn", model: "claude-opus-5-5", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "server_tool_use", id: "s0", name: "web_search", input: { query: "q" } }] };
    const { client, calls } = fakeClient([paused, researchReply]);
    const r = await researchOfficial("목포수협", "", client);
    expect(calls).toHaveLength(2);
    expect((calls[1].messages as unknown[]).length).toBe(2);
    expect(r.sources).toHaveLength(2);
  });
});

describe("지적기사 바로 만들기 API", () => {
  beforeEach(() => store.resetForTests());

  it("기관 이름만 넣으면 공식 기록 → 사안 → 초안(반론 질문·근거 포함)이 바로 나온다", async () => {
    const admin = await makeUser("admin@x.kr");
    const research = await import("@/lib/critique/research");
    const spy = vi.spyOn(research, "researchOfficial").mockResolvedValue({
      summary: "요약",
      sources: [{ id: 1, label: "조합 제재내용 공시", origin: "web", date: "2026-07-14", text: "목포수협 직원 4명 경고", truncated: false, url: "https://www.suhyup.co.kr/sanction/1" }],
    });
    claudeJson.mockReset().mockImplementation((o: { system: string }) => {
      if (o.system.includes("지적할 만한 사안")) return Promise.resolve({ issues: [{ title: "담보평가 절차 위반 경고", summary: "직원 4명 경고", sourceIds: [1] }, { title: "두 번째 사안", summary: "s", sourceIds: [1] }] });
      if (o.system.includes("팩트체크")) return Promise.resolve({ results: [{ index: 0, status: "ok", note: "" }] });
      return Promise.resolve({ headline: "목포수협 직원 4명 경고", subhead: "담보평가 절차 위반\n내부통제 허점", lead: { text: "목포수협 직원 4명이 경고를 받았다.", sourceIds: [1] }, body: [], checkItems: [], agencyQuestions: ["절차 누락 경위는?"], followUps: [] });
    });
    const res = await autoRoute.POST(req("/x", { method: "POST", cookie: admin.cookie, json: { target: "목포수협" } }));
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.article.kind).toBe("critique");
    expect(out.article.draft.agencyQuestions).toEqual(["절차 누락 경위는?"]);
    expect(out.article.draft.body.at(-1).text).toBe("[반론 확인 구간: 목포수협 홍보팀/담당부서 질의 필요]");
    expect(out.article.sources[0].url).toBe("https://www.suhyup.co.kr/sanction/1");
    expect(out.otherIssues.map((i: { title: string }) => i.title)).toEqual(["두 번째 사안"]);
    expect(out.sessionId).toBeTruthy();
    spy.mockRestore();
  });

  it("공식 기록을 하나도 못 찾으면 안내와 함께 422", async () => {
    const admin = await makeUser("admin@x.kr");
    const research = await import("@/lib/critique/research");
    const spy = vi.spyOn(research, "researchOfficial").mockResolvedValue({ summary: "", sources: [] });
    const res = await autoRoute.POST(req("/x", { method: "POST", cookie: admin.cookie, json: { target: "없는기관" } }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("공식 기록");
    spy.mockRestore();
  });
});

describe("지적기사 표현 점검 (매뉴얼 4장)", async () => {
  const { checkCritiqueExpressions } = await import("@/lib/critique/expressions");
  it("단정·감정 수식어를 짚는다", () => {
    const r = checkCritiqueExpressions("조합의 비리와 고의적 은폐가 드러나 충격을 주고 있다. 불법 자행");
    for (const w of ["비리", "고의적 은폐", "충격", "불법 자행"]) expect(r.some((x) => x.includes(`'${w}'`)), w).toBe(true);
    expect(checkCritiqueExpressions("경고 처분을 받았다는 지적이 나왔다")).toEqual([]);
  });
});
