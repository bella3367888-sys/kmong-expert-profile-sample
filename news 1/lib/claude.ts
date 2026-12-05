import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { recordUsage } from "./meter";
import { getSettings } from "./settings";

export const MODEL = "claude-opus-5-5";

/** basic: 무료 초안 / pro: 유료 초안·문체·홍보·지적 / verify: 원문 대조 */
export type Tier = "basic" | "pro" | "verify";
export const MODEL_BY_TIER: Record<Tier, string> = { basic: "claude-haiku-5-5", pro: "claude-opus-5-5", verify: "claude-sonnet-5-5" };
const EFFORT_BY_TIER: Record<Tier, "medium" | "high"> = { basic: "medium", pro: "high", verify: "high" };

export function apiKey(): string {
  return process.env.ANTHROPIC_API_KEY || getSettings().anthropicApiKey;
}

export type ClaudeErrorKind = "key" | "refusal" | "parse" | "network";

const MESSAGES: Record<ClaudeErrorKind, string> = {
  key: "설정에서 Claude API 키를 확인하세요.",
  refusal: "AI가 이 요청 처리를 거절했습니다. 자료 내용을 확인하거나 다시 시도해 주세요.",
  parse: "AI 응답을 읽지 못했습니다. 다시 시도해 주세요.",
  network: "Claude 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.",
};

export class ClaudeError extends Error {
  constructor(public kind: ClaudeErrorKind, cause?: unknown) {
    super(MESSAGES[kind], { cause });
    this.name = "ClaudeError";
  }
}

export interface ClaudeJsonOptions<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  tier: Tier;
}

export async function claudeJson<T>(opts: ClaudeJsonOptions<T>, client?: Anthropic): Promise<T> {
  const key = apiKey();
  if (!key) throw new ClaudeError("key");
  const c = client ?? new Anthropic({ apiKey: key });
  const model = MODEL_BY_TIER[opts.tier];
  // Haiku는 서버측 폴백을 지원하지 않는다.
  const fallback = opts.tier === "basic" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
  let res;
  try {
    // 긴 응답은 SDK가 비스트리밍 요청을 막으므로 스트리밍으로 받고 최종 메시지만 쓴다.
    const stream = c.beta.messages.stream({
      model,
      max_tokens: 32000,
      ...fallback,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
      output_config: { effort: EFFORT_BY_TIER[opts.tier], format: betaZodOutputFormat(opts.schema) },
    });
    res = await stream.finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ClaudeError("key", e);
    if (e instanceof Anthropic.APIConnectionError) throw new ClaudeError("network", e);
    throw e;
  }
  if (res.usage) recordUsage(res.model ?? model, res.usage);
  if (res.stop_reason === "refusal") throw new ClaudeError("refusal");
  if (res.parsed_output == null) throw new ClaudeError("parse");
  return res.parsed_output as T;
}

/** 키가 유효한지 모델 정보만 조회해 확인한다(토큰 비용 없음). */
export async function testClaudeKey(): Promise<void> {
  const key = apiKey();
  if (!key) throw new ClaudeError("key");
  try {
    await new Anthropic({ apiKey: key }).models.retrieve(MODEL);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ClaudeError("key", e);
    if (e instanceof Anthropic.APIConnectionError) throw new ClaudeError("network", e);
    throw e;
  }
}
