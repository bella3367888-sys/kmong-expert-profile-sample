import { describe, it, expect, beforeEach } from "vitest";
import { useTempData } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const { parseList, parseDetail, toDate } = await import("@/lib/crawl/adapter");
const { crawlOne } = await import("@/lib/crawl/runner");
const { AGENCY_SOURCES, sourceByCode } = await import("@/lib/crawl/agencies");
const { listPress } = await import("@/lib/press/pressStore");
import type { AgencySource } from "@/lib/crawl/agencies";

const base = (o: Partial<AgencySource>): AgencySource => ({ code: "t", name: "테스트청", region: "목포", category: "행정", listUrl: "https://ex.go.kr/list", verified: true, enabledByDefault: true, ...o });

describe("여러 날짜 표기", () => {
  it("26.12.04 / 2026.12.4 / 12-04 10:30", () => {
    expect(toDate("등록 26.12.04")).toBe("2026-12-04");
    expect(toDate("2026.12.4")).toBe("2026-12-04");
    expect(toDate("12-04 10:30", new Date("2026-12-05T00:00:00Z"))).toBe("2026-12-04");
  });
});

describe("사이트별 목록", () => {
  it("검찰청형: 자바스크립트 링크를 보기 주소로 바꾼다", () => {
    const html = `<table><tbody><tr><td>3</td><td><a href="javascript:doBbsContentView('5512');">목포지청, 보이스피싱 조직 기소</a></td><td>2026.12.04</td></tr></tbody></table>`;
    const items = parseList(base({ viewTemplate: "https://ex.go.kr/View.do?bcIdx={id}" }), html, "https://ex.go.kr/list");
    expect(items).toEqual([{ title: "목포지청, 보이스피싱 조직 기소", url: "https://ex.go.kr/View.do?bcIdx=5512", date: "2026-12-04" }]);
  });

  it("목포시청형: div.item 카드", () => {
    const html = `<div class="item"><a class="item_cont" href="/www/x/view?idx=99"><h3>목포시, 겨울철 대책 추진 새로운글</h3></a><dl><dd>안전총괄과</dd><dd class="date">2026-12-04</dd></dl></div>`;
    const items = parseList(base({ parser: "mokpo" }), html, "https://www.mokpo.go.kr/www/list");
    expect(items).toEqual([{ title: "목포시, 겨울철 대책 추진", url: "https://www.mokpo.go.kr/www/x/view?idx=99", date: "2026-12-04" }]);
  });

  it("교육청형: articleView 링크와 가까운 날짜", () => {
    const html = `<ul><li><div><a href="/news/articleView.html?idxno=123">교육청, 겨울방학 돌봄 확대</a> <em>본청</em> <em>2026.12.04 10:00</em></div></li></ul>`;
    const items = parseList(base({ parser: "edu" }), html, "https://www.jngjedu.kr/news/articleList.html");
    expect(items[0]).toEqual({ title: "교육청, 겨울방학 돌봄 확대", url: "https://www.jngjedu.kr/news/articleView.html?idxno=123", date: "2026-12-04", dept: "본청" });
  });

  it("행 안에 행이 겹쳐 있으면 가장 안쪽 행만 읽는다", () => {
    const html = `<ul><li>머리 2026-12-01<ul><li><a href="/v?id=1">첫 번째 보도자료 제목</a> 2026-12-04</li></ul></li></ul>`;
    const items = parseList(base({}), html, "https://ex.go.kr/list");
    expect(items.map((i) => i.title)).toEqual(["첫 번째 보도자료 제목"]);
  });
});

describe("본문 제목", () => {
  it("제목 칸이 없으면 og:title, 그다음 title", () => {
    const html = `<html><head><meta property="og:title" content="목포해경, 어선 화재 진압"><title>목록 | 목포해경</title></head><body><div class="view_cont">${"본문 ".repeat(30)}</div></body></html>`;
    expect(parseDetail(base({}), html, "https://ex.go.kr/v").title).toBe("목포해경, 어선 화재 진압");
  });
});

describe("수집 실행 확장", () => {
  beforeEach(() => store.resetForTests());
  const listHtml = (titles: string[]) => `<table><tbody>${titles.map((t, i) => `<tr><td><a href="/v?id=${encodeURIComponent(t)}${i}">${t}</a></td><td>2026-12-04</td></tr>`).join("")}</tbody></table>`;
  const view = `<div class="view_cont">${"본문입니다 ".repeat(20)}</div>`;
  const fake = (pages: Record<string, string>) => (async (url: string) => {
    const key = Object.keys(pages).find((k) => url.includes(k));
    if (!key) throw new Error("no " + url);
    return { ok: true, status: 200, headers: new Headers({ "content-type": "text/html; charset=utf-8" }), arrayBuffer: async () => new TextEncoder().encode(pages[key]).buffer };
  }) as unknown as typeof fetch;

  it("추가 게시판도 읽고, 제목 거르기(포함·제외)를 적용한다", async () => {
    const src = base({ listUrl: "https://ex.go.kr/a", extraUrls: ["https://ex.go.kr/b"], includeTitle: "목포", excludeTitle: "소방" });
    const f = fake({ "/a": listHtml(["목포시 예산 편성", "무안군 행사 안내", "목포소방서 훈련"]), "/b": listHtml(["목포항 시설 개선"]), "/v?": view });
    const r = await crawlOne(src, f, { now: new Date("2026-12-04T05:00:00Z") });
    expect(r.added).toBe(2);
    expect(listPress("x", { days: 30 }).map((i) => i.title).sort()).toEqual(["목포시 예산 편성", "목포항 시설 개선"].sort());
  });

  it("인증서 오류가 나면 인증서 검사를 끈 방식으로 다시 받는다", async () => {
    const tlsFail = (async () => {
      const e = new TypeError("fetch failed") as Error & { cause?: unknown };
      e.cause = Object.assign(new Error("unable to verify the first certificate"), { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" });
      throw e;
    }) as unknown as typeof fetch;
    const insecure = async (url: string) => ({ data: Buffer.from(url.includes("/v?") ? view : listHtml(["인증서 문제 기관 보도자료"])), contentType: "text/html; charset=utf-8" });
    const r = await crawlOne(base({ listUrl: "https://ex.go.kr/a" }), tlsFail, { now: new Date("2026-12-04T05:00:00Z"), insecureGet: insecure });
    expect(r.added).toBe(1);
  });

  it("전남포스트 수집기에서 확인한 게시판 주소를 쓴다", () => {
    expect(sourceByCode("mokpo")!.listUrl).toBe("https://www.mokpo.go.kr/www/mokpo_news/press_release/report_material");
    expect(sourceByCode("mokpo-police")!.listUrl).toBe("https://www.jnpolice.go.kr/?pid=MKP0302");
    expect(sourceByCode("jnfire")).toMatchObject({ includeTitle: "소방" });
    expect(AGENCY_SOURCES.filter((a) => a.enabledByDefault).length).toBeGreaterThanOrEqual(19);
  });
});
