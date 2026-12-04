import { AsyncLocalStorage } from "node:async_hooks";
import { getDb } from "./db";

export type UsageKind = "press" | "style" | "ad" | "critique" | "critique_search" | "verify" | "style_analyze";

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
}

/** USD / 1M 토큰 (입력, 출력). 캐시 읽기는 입력의 0.1배, 캐시 쓰기는 1.25배. */
const PRICE: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
const FALLBACK_PRICE: [number, number] = [5, 25];

export function costUsd(model: string, u: TokenUsage): number {
  const [inP, outP] = PRICE[model] ?? FALLBACK_PRICE;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const searches = u.server_tool_use?.web_search_requests ?? 0; // 웹 검색 1천 회당 10달러
  return (u.input_tokens * inP + cacheRead * inP * 0.1 + cacheWrite * inP * 1.25 + u.output_tokens * outP) / 1_000_000 + searches * 0.01;
}

const store = new AsyncLocalStorage<{ userId: string; kind: UsageKind }>();

/** fn 안에서 일어나는 모든 Claude 호출의 사용량을 이 사용자·종류로 기록한다. */
export function withMeter<T>(ctx: { userId: string; kind: UsageKind }, fn: () => Promise<T>): Promise<T> {
  return store.run(ctx, fn);
}

/** claude.ts가 응답마다 부른다. 계량 범위 밖이면 기록하지 않는다. */
export function recordUsage(model: string, u: TokenUsage): void {
  const ctx = store.getStore();
  if (!ctx) return;
  getDb()
    .prepare("INSERT INTO usage (user_id, kind, model, input_tokens, output_tokens, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(ctx.userId, ctx.kind, model, u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), u.output_tokens, costUsd(model, u), new Date().toISOString());
}
