import { describe, it, expect, beforeEach, vi } from "vitest";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const claudeJson = vi.fn();
vi.mock("@/lib/claude", async (orig) => ({ ...(await orig<typeof import("@/lib/claude")>()), claudeJson: (...a: unknown[]) => claudeJson(...a) }));

const store = await import("@/lib/store");
const { styleBlock, saveStyle, getStyle, analyzeStyle } = await import("@/lib/style");
const styleRoute = await import("@/app/api/style/route");
const previewRoute = await import("@/app/api/articles/[id]/style-preview/route");
const { createFromUpload } = await import("@/lib/createFromPress");

const summary = { lead: "날짜로 시작", endings: "~했다", sentenceLength: "짧음", phrases: ["이에 따라"], headline: "주어+동사", quotes: "큰따옴표", other: "" };
const draftReply = { headline: "제목", subhead: "", lead: { text: "리드 100명", sourceIds: [1] }, body: [], checkItems: [] };
const sampleA = "가나다라 기사 하나. ".repeat(10);

function reply(opts: { system: string }) {
  if (opts.system.includes("문체를 분석")) return Promise.resolve(summary);
  if (opts.system.includes("팩트체크")) return Promise.resolve({ results: [{ index: 0, status: "ok", note: "" }] });
  return Promise.resolve(draftReply);
}

describe("내 문체", () => {
  let free: Awaited<ReturnType<typeof makeUser>>;
  let paid: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    claudeJson.mockReset().mockImplementation(reply);
    await makeUser("admin@x.kr");
    free = await makeUser("f@x.kr");
    paid = await makeUser("p@x.kr", { plan: "paid" });
  });

  it("샘플이 3편보다 적으면 분석하지 않는다", async () => {
    const res = await styleRoute.POST(req("/x", { method: "POST", cookie: free.cookie, json: { samples: ["하나", "둘"] } }));
    expect(res.status).toBe(400);
    expect(claudeJson).not.toHaveBeenCalled();
  });

  it("분석하면 요약을 저장하고, 비용은 기록하되 건수는 세지 않는다", async () => {
    const res = await styleRoute.POST(req("/x", { method: "POST", cookie: free.cookie, json: { samples: [sampleA, sampleA + "2", sampleA + "3"] } }));
    expect(res.status).toBe(200);
    expect(getStyle(free.user.id)!.summary).toEqual(summary);
    expect(claudeJson.mock.calls[0][0].tier).toBe("pro");
    const me = await (await import("@/lib/quota")).usageSummary(free.user);
    expect(me.pressLeft).toBe(5);
  });

  it("문체 블록: 요약과 예문 최대 3편, 사실을 가져오지 말라는 규칙", () => {
    const b = styleBlock({ samples: ["a1", "a2", "a3", "a4"], summary });
    expect(b.startsWith("<내문체>")).toBe(true);
    expect(b).toContain("a3");
    expect(b).not.toContain("a4");
    expect(b).toContain("이에 따라");
    expect(b).toContain("사실");
  });

  it("유료 사용자는 문체가 있으면 초안에 자동 적용, 다른 사람 문체는 섞이지 않는다", async () => {
    saveStyle(paid.user.id, { samples: ["유료기자 고유 예문"], summary });
    saveStyle(free.user.id, { samples: ["무료기자 고유 예문"], summary });
    await createFromUpload(paid.user.id, [], "자료 100명", "normal", null);
    const draftCall = claudeJson.mock.calls.find((c) => !c[0].system.includes("팩트체크"))![0];
    expect(draftCall.user).toContain("유료기자 고유 예문");
    expect(draftCall.user).not.toContain("무료기자 고유 예문");
    claudeJson.mockClear();
    await createFromUpload(free.user.id, [], "자료 100명", "normal", null);
    const freeCall = claudeJson.mock.calls.find((c) => !c[0].system.includes("팩트체크"))![0];
    expect(freeCall.user).not.toContain("<내문체>");
    expect(freeCall.tier).toBe("basic");
  });

  it("무료 비교는 3회까지, 4번째는 402, 결과는 styleDraft에 저장", async () => {
    saveStyle(free.user.id, { samples: ["예문"], summary });
    const a = await createFromUpload(free.user.id, [], "자료 100명", "normal", null);
    const p = { params: Promise.resolve({ id: a.id }) };
    for (let i = 0; i < 3; i++) {
      const r = await previewRoute.POST(req("/x", { method: "POST", cookie: free.cookie }), p);
      expect(r.status).toBe(200);
    }
    expect((await previewRoute.POST(req("/x", { method: "POST", cookie: free.cookie }), p)).status).toBe(402);
    expect(store.getArticle(free.user.id, a.id)!.styleDraft?.headline).toBe("제목");
    const previewCall = claudeJson.mock.calls.filter((c) => c[0].user.includes("<내문체>"));
    expect(previewCall.every((c) => c[0].tier === "pro")).toBe(true);
  });

  it("문체가 없으면 400, 남의 기사면 404", async () => {
    const a = await createFromUpload(free.user.id, [], "자료 100명", "normal", null);
    const p = { params: Promise.resolve({ id: a.id }) };
    expect((await previewRoute.POST(req("/x", { method: "POST", cookie: free.cookie }), p)).status).toBe(400);
    saveStyle(paid.user.id, { samples: ["예문"], summary });
    expect((await previewRoute.POST(req("/x", { method: "POST", cookie: paid.cookie }), p)).status).toBe(404);
  });

  it("analyzeStyle은 샘플을 6000자로 자르고 20편까지만 보낸다", async () => {
    await analyzeStyle(Array.from({ length: 25 }, (_, i) => `${i}번`.padEnd(7000, "가")));
    const u = claudeJson.mock.calls[0][0].user as string;
    expect(u).toContain("19번");
    expect(u).not.toContain("20번");
    expect(u.length).toBeLessThan(20 * 6100);
  });
});

describe("예전 기사 파일로 넣기", async () => {
  const extractRoute = await import("@/app/api/style/extract/route");
  it("txt·문서 파일에서 글을 뽑고, 못 읽은 파일은 이유를 알려 준다", async () => {
    store.resetForTests();
    const u = await makeUser("me@x.kr");
    const form = new FormData();
    form.append("files", new File([Buffer.from("목포시는 4일 겨울철 대책을 발표했다.")], "기사1.txt"));
    form.append("files", new File([Buffer.from("not a pdf")], "깨진.pdf"));
    const res = await extractRoute.POST(req("/x", { method: "POST", cookie: u.cookie, body: form }));
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out[0]).toEqual({ fileName: "기사1.txt", text: "목포시는 4일 겨울철 대책을 발표했다." });
    expect(out[1].fileName).toBe("깨진.pdf");
    expect(out[1].error).toBeTruthy();
  });
});
