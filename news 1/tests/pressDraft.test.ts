import { describe, it, expect, vi, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { Source } from "@/lib/types";

process.env.NW_SETTINGS_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "s.json");

const claudeJson = vi.fn();
vi.mock("@/lib/claude", () => ({ claudeJson: (...a: unknown[]) => claudeJson(...a) }));

const { saveSettings } = await import("@/lib/settings");
const { writePressDraft } = await import("@/lib/pressDraft");

const sources: Source[] = [
  { id: 1, label: "목포수협 보도자료.hwp", origin: "mail", date: "2026-12-02", text: "목포수협 위판액 1,234억원. 담당 061-270-1234", truncated: false },
];

const s = (text: string, ids = [1]) => ({ text, sourceIds: ids });
function reply(bodyCount: number, extra: Partial<Record<string, unknown>> = {}) {
  return {
    headline: "목포수협 위판액 1234억 돌파",
    subhead: "역대 최고",
    lead: s("목포수협의 올해 위판액이 1,234억원을 기록했다."),
    body: Array.from({ length: bodyCount }, (_, i) => s(`본문 문장 ${i + 1}.`)),
    checkItems: [],
    ...extra,
  };
}

describe("writePressDraft", () => {
  beforeEach(() => {
    claudeJson.mockReset();
    fs.rmSync(process.env.NW_SETTINGS_PATH!, { force: true });
  });

  it("없는 출처 번호는 지운다", async () => {
    claudeJson.mockResolvedValue(reply(9, { body: [s("문장.", [1, 9])] }));
    const d = await writePressDraft(sources, { length: "normal", agencyName: "목포수협", tier: "basic" });
    expect(d.body[0].sourceIds).toEqual([1]);
  });

  it("전화번호를 가린다", async () => {
    claudeJson.mockResolvedValue(reply(9, { body: [s("문의는 061-270-1234로 하면 된다.")] }));
    const d = await writePressDraft(sources, { length: "normal", agencyName: null, tier: "basic" });
    expect(d.body[0].text).toBe("문의는 [전화번호]로 하면 된다.");
  });

  it("빈 문장은 지운다", async () => {
    claudeJson.mockResolvedValue(reply(9, { body: [s("  "), s("문장.")] }));
    const d = await writePressDraft(sources, { length: "normal", agencyName: null, tier: "basic" });
    expect(d.body.map((b) => b.text)).toEqual(["문장."]);
  });

  it("문체 블록이 있을 때만 user 맨 앞에 넣는다", async () => {
    claudeJson.mockResolvedValue(reply(9));
    await writePressDraft(sources, { length: "normal", agencyName: null, tier: "basic" });
    expect(claudeJson.mock.calls[0][0].user).not.toContain("<내문체>");
    await writePressDraft(sources, { length: "normal", agencyName: null, tier: "pro", style: "<내문체>예시 기사 본문</내문체>" });
    expect(claudeJson.mock.calls[1][0].user.startsWith("<내문체>")).toBe(true);
  });

  it("단신인데 본문이 길면 확인 항목에 경고", async () => {
    claudeJson.mockResolvedValue(reply(9));
    const d = await writePressDraft(sources, { length: "short", agencyName: null, tier: "basic" });
    expect(d.checkItems).toContain("요청 분량과 다릅니다");
  });

  it("지정한 등급으로 부르고 자료 번호와 원문을 넘긴다", async () => {
    claudeJson.mockResolvedValue(reply(9));
    await writePressDraft(sources, { length: "normal", agencyName: "목포수협", memo: "위판액 강조", tier: "pro" });
    const arg = claudeJson.mock.calls[0][0];
    expect(arg.tier).toBe("pro");
    expect(arg.user).toContain("[자료 1]");
    expect(arg.user).toContain("목포수협 위판액 1,234억원");
    expect(arg.user).toContain("위판액 강조");
  });
});
