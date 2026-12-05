/** 서버가 시작될 때 한 번 실행된다. 정해진 시각 작업(수집·정리·결제)을 건다. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NW_SCHEDULER !== "off") {
      const { startScheduler } = await import("./lib/schedulerRun");
      startScheduler();
    }
  }
}
