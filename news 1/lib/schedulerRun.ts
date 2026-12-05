import { dueJobs, slotOf, type Job } from "./scheduler";

const lastRun: Record<string, string> = {};
let started = false;

async function run(job: Job): Promise<void> {
  if (job === "crawl") {
    const { crawlAll } = await import("./crawl/runner");
    await crawlAll();
  } else if (job === "cleanup") {
    const { purgeOtherMail } = await import("./press/inbound");
    const { purgeCritiqueSessions } = await import("./cleanup");
    purgeOtherMail();
    purgeCritiqueSessions();
  } else if (job === "billing") {
    const { chargeDue } = await import("./billing");
    await chargeDue(new Date());
  }
}

export function startScheduler(): void {
  if (started) return;
  started = true;
  setInterval(() => {
    const now = new Date();
    for (const job of dueJobs(now, lastRun)) {
      lastRun[job] = slotOf(now);
      run(job).catch((e) => console.error(`[news-writer] 예약 작업 ${job} 실패:`, e instanceof Error ? e.message : e));
    }
  }, 60_000).unref?.();
}
