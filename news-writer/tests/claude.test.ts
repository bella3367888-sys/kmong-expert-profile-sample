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
const base = { system: "s", user: "u", schema, effort: "high" as const };

function fakeClient(impl: (params: Record<string, unknown>) => unknown) {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          calls.push(params);
          return impl(params);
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
