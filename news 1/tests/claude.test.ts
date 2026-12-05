import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";

process.env.NW_SETTINGS_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "s.json");
const { saveSettings } = await import("@/lib/settings");
const { claudeJson, ClaudeError } = await import("@/lib/claude");

const schema = z.object({ answer: z.string() });
const base = { system: "s", user: "u", schema, tier: "pro" as const };

function fakeClient(impl: (params: Record<string, unknown>) => unknown) {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        stream: (params: Record<string, unknown>) => {
          calls.push(params);
          return { finalMessage: async () => impl(params) };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, calls };
}

describe("claudeJson", () => {
  beforeEach(() => saveSettings({ anthropicApiKey: "sk-test-0000" }));

  it("정상 응답의 parsed_output을 돌려주고 정해진 모델·폴백을 쓴다", async () => {
    const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", parsed_output: { answer: "ok" } }));
    await expect(claudeJson(base, client)).resolves.toEqual({ answer: "ok" });
    expect(calls[0]).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "high" } });
    expect(calls[0]).not.toHaveProperty("temperature");
    expect(calls[0].betas).toContain("server-side-fallback-2026-07-01");
  });

  it("basic 등급은 Haiku, 폴백 베타 없이 effort medium", async () => {
    const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", parsed_output: { answer: "ok" } }));
    await claudeJson({ ...base, tier: "basic" }, client);
    expect(calls[0]).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "medium" } });
    expect(calls[0]).not.toHaveProperty("fallbacks");
    expect(calls[0]).not.toHaveProperty("betas");
  });

  it("verify 등급은 Sonnet과 폴백", async () => {
    const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", parsed_output: { answer: "ok" } }));
    await claudeJson({ ...base, tier: "verify" }, client);
    expect(calls[0]).toMatchObject({ model: "claude-sonnet-5-5", fallbacks: "default", output_config: { effort: "high" } });
  });

  it("환경변수 ANTHROPIC_API_KEY가 있으면 설정 파일 키가 없어도 호출한다", async () => {
    fs.writeFileSync(process.env.NW_SETTINGS_PATH!, JSON.stringify({ anthropicApiKey: "" }));
    process.env.ANTHROPIC_API_KEY = "sk-env-1111";
    try {
      const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", parsed_output: { answer: "ok" } }));
      await claudeJson(base, client);
      expect(calls).toHaveLength(1);
    } finally {
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it("401이면 kind key", async () => {
    const { client } = fakeClient(() => {
      throw new Anthropic.AuthenticationError(401, { error: {} }, "bad key", new Headers());
    });
    const err = await claudeJson(base, client).catch((e) => e);
    expect(err).toBeInstanceOf(ClaudeError);
    expect(err.kind).toBe("key");
    expect(err.message).toContain("설정에서 Claude API 키를 확인하세요");
  });

  it("키가 비어 있으면 호출하지 않고 kind key", async () => {
    saveSettings({ anthropicApiKey: "x" });
    const file = process.env.NW_SETTINGS_PATH!;
    fs.writeFileSync(file, JSON.stringify({ anthropicApiKey: "" }));
    const { client, calls } = fakeClient(() => ({}));
    const err = await claudeJson(base, client).catch((e) => e);
    expect(err.kind).toBe("key");
    expect(calls).toHaveLength(0);
  });

  it("거절이면 kind refusal", async () => {
    const { client } = fakeClient(() => ({ stop_reason: "refusal", parsed_output: null }));
    const err = await claudeJson(base, client).catch((e) => e);
    expect(err.kind).toBe("refusal");
    expect(err.message).toContain("거절");
  });

  it("parsed_output이 없으면 kind parse", async () => {
    const { client } = fakeClient(() => ({ stop_reason: "end_turn", parsed_output: null }));
    expect((await claudeJson(base, client).catch((e) => e)).kind).toBe("parse");
  });

  it("연결 오류면 kind network", async () => {
    const { client } = fakeClient(() => {
      throw new Anthropic.APIConnectionError({ message: "down" });
    });
    expect((await claudeJson(base, client).catch((e) => e)).kind).toBe("network");
  });
});

describe("claudeJson with a real SDK client", () => {
  beforeEach(() => saveSettings({ anthropicApiKey: "sk-test-0000" }));

  it("실제 SDK 클라이언트로 요청이 서버까지 나간다 (긴 응답 시간 제한에 막히지 않음)", async () => {
    const sent: string[] = [];
    const message = {
      id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5",
      content: [{ type: "text", text: JSON.stringify({ answer: "ok" }) }],
      stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    };
    const events = [
      { type: "message_start", message: { ...message, content: [], stop_reason: null } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: JSON.stringify({ answer: "ok" }) } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
      { type: "message_stop" },
    ];
    const fetch = async (url: string | URL | Request, init?: RequestInit) => {
      sent.push(String(url));
      const body = JSON.parse(String(init?.body));
      if (body.stream) {
        const sse = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
        return new Response(sse, { headers: { "content-type": "text/event-stream" } });
      }
      return Response.json(message);
    };
    const client = new Anthropic({ apiKey: "sk-test-0000", fetch: fetch as typeof globalThis.fetch, maxRetries: 0 });
    await expect(claudeJson(base, client)).resolves.toEqual({ answer: "ok" });
    expect(sent).toHaveLength(1);
  });
});
