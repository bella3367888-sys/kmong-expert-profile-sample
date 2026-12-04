import { getDb } from "../db";
import { listAgencies } from "../store";
import { matchAgency } from "../pressFilter";

const KST = 9 * 3600_000;
const DIGEST_HOUR = 14;

/** 가장 최근 오후 2시(한국 시간)까지 24시간 동안의 모음 구간. */
export function digestWindow(now = new Date()): { from: string; to: string; ready: boolean } {
  const k = new Date(now.getTime() + KST);
  let to = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), DIGEST_HOUR) - KST;
  if (to > now.getTime()) to -= 86400_000;
  return { from: new Date(to - 86400_000).toISOString(), to: new Date(to).toISOString(), ready: true };
}

export interface DigestItem {
  id: string;
  origin: "web" | "mail";
  title: string;
  region: string | null;
  postedAt: string;
  snippet: string;
  doneArticleId: string | null;
}

export interface DigestGroup {
  name: string;
  region: string | null;
  items: DigestItem[];
}

/** 구간 안의 공용 보도자료와 내 메일 보도자료를 기관별로 묶는다. 지역 필터는 공용 항목에만. */
export function buildDigest(userId: string, regions: string[], now = new Date()) {
  const w = digestWindow(now);
  const rows = getDb()
    .prepare(
      `SELECT p.id, p.origin, p.title, p.region, p.from_addr, p.agency_code, COALESCE(p.posted_at, p.fetched_at) AS t, substr(p.body_text, 1, 160) AS snippet, d.article_id AS done
       FROM press_items p LEFT JOIN press_done d ON d.press_id = p.id AND d.user_id = ?
       WHERE (p.user_id IS NULL OR p.user_id = ?) AND COALESCE(p.posted_at, p.fetched_at) >= ? AND COALESCE(p.posted_at, p.fetched_at) < ?
       ORDER BY t DESC`,
    )
    .all(userId, userId, w.from, w.to) as {
    id: string; origin: "web" | "mail"; title: string; region: string | null; from_addr: string | null; agency_code: string | null; t: string; snippet: string; done: string | null;
  }[];
  const agencies = listAgencies();
  const groups = new Map<string, DigestGroup>();
  for (const r of rows) {
    if (r.origin === "web" && regions.length && !(r.region && regions.includes(r.region))) continue;
    const name = r.origin === "web"
      ? r.from_addr ?? "기관"
      : agencies.find((a) => a.id === (r.agency_code ?? matchAgency(r.from_addr ?? "", agencies)))?.name ?? "내 메일";
    const g = groups.get(name) ?? { name, region: r.region, items: [] };
    g.items.push({ id: r.id, origin: r.origin, title: r.title, region: r.region, postedAt: r.t, snippet: r.snippet, doneArticleId: r.done });
    groups.set(name, g);
  }
  const list = [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, "ko"));
  return { window: w, groups: list, total: list.reduce((s, g) => s + g.items.length, 0) };
}
