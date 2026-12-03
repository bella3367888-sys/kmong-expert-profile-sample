import { describe, it, expect } from "vitest";
import { dueJobs } from "@/lib/scheduler";

const at = (kst: string) => new Date(`${kst}+09:00`);

describe("정해진 시각 작업", () => {
  it("수집은 한국 시간 7·10·13·16·19시 5분 이후 한 번씩", () => {
    const last: Record<string, string> = {};
    expect(dueJobs(at("2026-12-03T07:04:00"), last)).toEqual([]);
    expect(dueJobs(at("2026-12-03T07:05:00"), last)).toEqual(["crawl"]);
    last.crawl = "2026-12-03T07";
    expect(dueJobs(at("2026-12-03T07:30:00"), last)).toEqual([]);
    expect(dueJobs(at("2026-12-03T08:05:00"), last)).toEqual([]);
    expect(dueJobs(at("2026-12-03T10:06:00"), last)).toEqual(["crawl"]);
  });

  it("정리는 매일 4시, 결제는 매일 9시", () => {
    expect(dueJobs(at("2026-12-03T04:10:00"), {})).toEqual(["cleanup"]);
    expect(dueJobs(at("2026-12-03T09:10:00"), {})).toEqual(["billing"]);
    expect(dueJobs(at("2026-12-03T09:10:00"), { billing: "2026-12-03T09" })).toEqual([]);
  });
});
