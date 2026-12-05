export type Job = "crawl" | "cleanup" | "billing";

/** 작업별 [시, 분] (한국 시간). 오후 2시 수집은 "2시 모음"을 정각에 준비하려고 0분에 돈다. */
const JOB_TIMES: Record<Job, [number, number][]> = {
  crawl: [[7, 5], [10, 5], [13, 5], [14, 0], [16, 5], [19, 5]],
  cleanup: [[4, 5]],
  billing: [[9, 5]],
};

/** 한국 시간 기준 "YYYY-MM-DDTHH" 칸. 같은 칸에서는 한 번만 실행한다. */
function kstSlot(now: Date): { slot: string; hour: number; minute: number } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return { slot: k.toISOString().slice(0, 13), hour: k.getUTCHours(), minute: k.getUTCMinutes() };
}

/** 지금 실행할 작업. lastRun에는 작업별 마지막 실행 칸을 넣는다. */
export function dueJobs(now: Date, lastRun: Record<string, string>): Job[] {
  const { slot, hour, minute } = kstSlot(now);
  return (Object.keys(JOB_TIMES) as Job[]).filter((j) => JOB_TIMES[j].some(([h, m]) => h === hour && minute >= m) && lastRun[j] !== slot);
}

export function slotOf(now: Date): string {
  return kstSlot(now).slot;
}
