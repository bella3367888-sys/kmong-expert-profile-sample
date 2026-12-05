import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { useTempData } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const { parseList, parseDetail, normalizeUrl } = await import("@/lib/crawl/adapter");
const { AGENCY_SOURCES, sourceByCode } = await import("@/lib/crawl/agencies");
const { crawlOne, crawlAll, crawlStatus, setCrawlEnabled } = await import("@/lib/crawl/runner");
const { listPress } = await import("@/lib/press/pressStore");

const fx = (n: string) => fs.readFileSync(path.join(__dirname, "fixtures", "crawl", n), "utf8");
const muan = sourceByCode("muan")!;
const shinan = sourceByCode("shinan")!;

function fakeFetch(map: Record<string, string | Error>) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    const key = Object.keys(map).find((k) => url.includes(k));
    const v = key ? map[key] : new Error("not found " + url);
    if (v instanceof Error) throw v;
    return { ok: true, status: 200, headers: new Headers({ "content-type": "text/html; charset=utf-8" }), arrayBuffer: async () => new TextEncoder().encode(v).buffer };
  };
  return { f: f as unknown as typeof fetch, calls };
}

describe("게시판 읽기", () => {
  it("무안군 목록: 제목·주소·날짜", () => {
    const items = parseList(muan, fx("muan_list.html"), muan.listUrl);
    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items[0]).toMatchObject({ title: "영인효원 장학회, 몽탄면 학생 15명에 장학금 수여", date: "2026-12-02" });
    expect(items[0].url).toBe("https://www.muan.go.kr/www/openmuan/new/report/report?idx=15208273&mode=view");
  });

  it("신안군 목록: 페이지 관련 주소 조각은 빼고 비교한다", () => {
    const items = parseList(shinan, fx("shinan_list.html"), shinan.listUrl);
    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items[0].date).toBe("2026-12-02");
    expect(normalizeUrl(items[0].url)).toBe("https://www.shinan.go.kr/home/www/openinfo/participation_07/participation_07_03/show/145235");
  });

  it("무안군 본문·첨부", () => {
    const d = parseDetail(muan, fx("muan_view.html"), "https://www.muan.go.kr/www/openmuan/new/report/report?idx=15208268&mode=view");
    expect(d.title).toBe("무안군, 겨울철 건강 취약계층 한랭질환 예방 나서");
    expect(d.text).toContain("ICT융합 방문건강관리사업");
    expect(d.text).not.toContain("공공누리");
    expect(d.text).not.toContain("<br");
    expect(d.files).toHaveLength(1);
    expect(d.files[0].name).toBe("붙임2 무안군 보건소 전경.png");
    expect(d.files[0].url.startsWith("https://www.muan.go.kr/ybscript.io/common/file_download/")).toBe(true);
  });

  it("신안군 본문과 전체 제목", () => {
    const d = parseDetail(shinan, fx("shinan_view.html"), "https://www.shinan.go.kr/home/www/openinfo/participation_07/participation_07_03/show/145229");
    expect(d.title).toContain("신안군 농어촌 기본소득 사각지대 해소 노력");
    expect(d.text).toContain("찾아가는 이동장터");
    expect(d.text.length).toBeGreaterThan(300);
    expect(d.text).not.toContain("현 페이지 엑셀로 다운");
  });
});

describe("수집 실행", () => {
  beforeEach(() => store.resetForTests());

  it("새 글만 저장하고, 두 번째에는 0건", async () => {
    const { f } = fakeFetch({ "new/report/report?idx=": fx("muan_view.html"), "openmuan/new/report": fx("muan_list.html"), file_download: "PNGDATA" });
    const first = await crawlOne(muan, f, { maxItems: 3, now: new Date("2026-12-03T00:00:00Z") });
    expect(first.added).toBe(3);
    const second = await crawlOne(muan, f, { maxItems: 3, now: new Date("2026-12-03T00:00:00Z") });
    expect(second.added).toBe(0);
    const items = listPress("anyone", { days: 30 });
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ origin: "web", region: "무안", agencyCode: "muan" });
  });

  it("너무 오래된 글은 가져오지 않는다", async () => {
    const { f } = fakeFetch({ "new/report/report?idx=": fx("muan_view.html"), "openmuan/new/report": fx("muan_list.html"), file_download: "PNG" });
    const r = await crawlOne(muan, f, { maxItems: 10, now: new Date("2027-01-30T00:00:00Z") });
    expect(r.added).toBe(0);
  });

  it("한 기관이 실패해도 나머지는 저장하고, 실패를 기록한다", async () => {
    const { f } = fakeFetch({
      "new/report/report?idx=": fx("muan_view.html"), "openmuan/new/report": fx("muan_list.html"), file_download: "PNG",
      "participation_07_03": new Error("ECONNRESET"),
    });
    const out = await crawlAll(f, { codes: ["shinan", "muan"], maxItems: 2, now: new Date("2026-12-03T00:00:00Z"), delayMs: 0 });
    expect(out.shinan.ok).toBe(false);
    expect(out.muan).toMatchObject({ ok: true, added: 2 });
    const st = crawlStatus();
    expect(st.find((s) => s.code === "shinan")).toMatchObject({ lastError: expect.stringContaining("ECONNRESET") });
    expect(st.find((s) => s.code === "shinan")!.failSince).not.toBeNull();
    expect(st.find((s) => s.code === "muan")!.lastOkAt).not.toBeNull();
  });

  it("끈 기관은 수집하지 않는다", async () => {
    setCrawlEnabled("muan", false);
    const { f, calls } = fakeFetch({});
    await crawlAll(f, { codes: ["muan"], delayMs: 0 });
    expect(calls).toHaveLength(0);
  });

  it("기관 목록: 코드 중복 없고, 지역은 서남부권 목록 안", async () => {
    const { REGIONS } = await import("@/lib/regions");
    const codes = AGENCY_SOURCES.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const a of AGENCY_SOURCES) expect(REGIONS as readonly string[]).toContain(a.region);
    expect(AGENCY_SOURCES.length).toBeGreaterThanOrEqual(25);
  });
});

describe("수집 실패를 놓치지 않는다 (검토 반영)", () => {
  beforeEach(() => store.resetForTests());

  it("목록에서 글을 하나도 못 읽으면(구조 변경) 실패로 기록한다", async () => {
    const { f } = fakeFetch({ "openmuan/new/report": "<html><body><p>새 디자인</p></body></html>" });
    const out = await crawlAll(f, { codes: ["muan"], delayMs: 0 });
    expect(out.muan.ok).toBe(false);
    expect(out.muan.error).toContain("구조");
    expect(crawlStatus().find((s) => s.code === "muan")!.failSince).not.toBeNull();
  });

  it("글 하나가 계속 실패해도 나머지 글은 저장한다", async () => {
    const list = fx("muan_list.html");
    const { f } = fakeFetch({ "idx=15208273": new Error("deleted post"), "new/report/report?idx=": fx("muan_view.html"), "openmuan/new/report": list, file_download: "PNG" });
    const r = await crawlOne(muan, f, { maxItems: 3, now: new Date("2026-12-03T00:00:00Z") });
    expect(r.added).toBe(2);
  });
});

describe("실제 접속에 쓰는 요청 (검토 반영)", () => {
  beforeEach(() => store.resetForTests());
  it("요청 헤더는 실제 fetch가 받아들이는 글자(Latin-1)만 쓴다", async () => {
    const seen: Headers[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      const h = new Headers(init?.headers); // 실제 fetch처럼 한글이 있으면 여기서 오류
      seen.push(h);
      const html = url.includes("idx=") ? fx("muan_view.html") : url.includes("file_download") ? "PNG" : fx("muan_list.html");
      return { ok: true, status: 200, headers: new Headers({ "content-type": "text/html; charset=utf-8" }), arrayBuffer: async () => new TextEncoder().encode(html).buffer };
    }) as unknown as typeof fetch;
    const r = await crawlOne(muan, f, { maxItems: 1, now: new Date("2026-12-03T00:00:00Z") });
    expect(r.added).toBe(1);
    expect(seen[0].get("user-agent")).toMatch(/Mozilla/);
  });
});
