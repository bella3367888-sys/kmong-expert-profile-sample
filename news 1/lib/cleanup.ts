import { getDb } from "./db";

/** 24시간 지난 지적기사 검색 임시 저장을 지운다. */
export function purgeCritiqueSessions(now = new Date()): number {
  return getDb().prepare("DELETE FROM critique_sessions WHERE created_at < ?").run(new Date(now.getTime() - 86400_000).toISOString()).changes;
}
