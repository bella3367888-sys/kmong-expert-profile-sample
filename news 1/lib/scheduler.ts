export type Job = "crawl" | "cleanup" | "billing";

const CRAWL_HOURS = [7, 10, 13, 16, 19];
const JOB_HOURS: Record<Job, number[]> = { crawl: CRAWL_HOURS, cleanup: [4], billing: [9] };
const MINUTE = 5;

/** 한국 시간 기준 "YYYY-MM-DDTHH" 칸. 같은 칸에서는 한 번만 실행한다. */
function kstSlot(now: Date): { slot: string; hour: number; minute: number } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return { slot: k.toISOString().slice(0, 13), hour: k.getUTCHours(), minute: k.getUTCMinutes() };
}

/** 지금 실행할 작업. lastRun에는 작업별 마지막 실행 칸을 넣는다. */
export function dueJobs(now: Date, lastRun: Record<string, string>): Job[] {
  const { slot, hour, minute } = kstSlot(now);
  if (minute < MINUTE) return [];
  return (Object.keys(JOB_HOURS) as Job[]).filter((j) => JOB_HOURS[j].includes(hour) && lastRun[j] !== slot);
}

export function slotOf(now: Date): string {
  return kstSlot(now).slot;
}
