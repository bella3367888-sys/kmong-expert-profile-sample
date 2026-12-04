import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useTempData, req, makeUser } from "./helpers";
useTempData();

const store = await import("@/lib/store");
const { savePressItem } = await import("@/lib/press/pressStore");
const { digestWindow } = await import("@/lib/press/digest");
const route = await import("@/app/api/press/digest/route");

const kst = (s: string) => new Date(`${s}+09:00`);
const item = (title: string, region: string | null, postedAt: string, userId: string | null = null, from = "목포시청") =>
  savePressItem({ origin: userId ? "mail" : "web", userId, agencyCode: null, region, title, url: null, from, postedAt: kst(postedAt).toISOString(), bodyText: "본문", files: [], dedupeKey: title });

describe("오후 2시 보도자료 모음", () => {
  afterEach(() => vi.useRealTimers());

  it("모음 구간: 2시 전이면 어제 2시~오늘 아침이 아닌, 전날 2시까지의 모음", () => {
    expect(digestWindow(kst("2026-12-03T15:00:00"))).toEqual({ from: kst("2026-12-02T14:00:00").toISOString(), to: kst("2026-12-03T14:00:00").toISOString(), ready: true });
    expect(digestWindow(kst("2026-12-03T10:00:00"))).toEqual({ from: kst("2026-12-01T14:00:00").toISOString(), to: kst("2026-12-02T14:00:00").toISOString(), ready: true });
  });

  it("구간 안의 공용·내 메일만, 기관별로 묶고, 남의 메일은 빼고, 내 지역으로 거른다", async () => {
    store.resetForTests();
    await makeUser("admin@x.kr");
    const u1 = await makeUser("u1@x.kr");
    const u2 = await makeUser("u2@x.kr");
    item("목포 A", "목포", "2026-12-03T09:00:00");
    item("목포 B", "목포", "2026-12-03T11:00:00");
    item("신안 C", "신안", "2026-12-03T10:00:00", null, "신안군청");
    item("너무 늦음", "목포", "2026-12-03T14:30:00");
    item("너무 이름", "목포", "2026-12-02T13:00:00");
    item("내 메일", null, "2026-12-03T08:00:00", u1.user.id, "a@suhyup.kr");
    item("남의 메일", null, "2026-12-03T08:00:00", u2.user.id, "b@x.kr");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(kst("2026-12-03T15:00:00"));
    const all = await (await route.GET(req("/api/press/digest", { cookie: u1.cookie }))).json();
    const titles = all.groups.flatMap((g: { items: { title: string }[] }) => g.items.map((i) => i.title)).sort();
    expect(titles).toEqual(["내 메일", "목포 A", "목포 B", "신안 C"].sort());
    expect(all.total).toBe(4);
    expect(all.groups.find((g: { name: string }) => g.name === "목포시청").items).toHaveLength(2);
    const mokpo = await (await route.GET(req("/api/press/digest?regions=목포", { cookie: u1.cookie }))).json();
    expect(mokpo.groups.flatMap((g: { items: { title: string }[] }) => g.items.map((i) => i.title)).sort()).toEqual(["내 메일", "목포 A", "목포 B"].sort());
  });
});

describe("날짜를 골라 보는 모음", () => {
  it("날짜를 주면 그날 오후 2시까지의 24시간", () => {
    expect(digestWindow(kst("2026-12-04T09:00:00"), "2026-12-03")).toEqual({ from: kst("2026-12-02T14:00:00").toISOString(), to: kst("2026-12-03T14:00:00").toISOString(), ready: true });
  });
  it("오늘 날짜인데 아직 2시 전이면 지금까지 모인 것을 보여 주고 ready false", () => {
    const w = digestWindow(kst("2026-12-04T09:00:00"), "2026-12-04");
    expect(w).toEqual({ from: kst("2026-12-03T14:00:00").toISOString(), to: kst("2026-12-04T09:00:00").toISOString(), ready: false });
  });
});
