import { describe, it, expect, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nw-")), "settings.json");
process.env.NW_SETTINGS_PATH = file;
const s = await import("@/lib/settings");

describe("settings", () => {
  beforeEach(() => fs.rmSync(file, { force: true }));

  it("기본값을 돌려준다", () => {
    expect(s.getSettings()).toMatchObject({ anthropicApiKey: "", inboxDays: 3, styleExamples: [] });
  });

  it("비밀값은 끝 4자리만 보여 준다", () => {
    s.saveSettings({ anthropicApiKey: "sk-ant-abcdef1234", mailPassword: "pw-9876" });
    const pub = s.publicSettings();
    expect(pub.anthropicApiKey).toBe("••••1234");
    expect(pub.mailPassword).toBe("••••9876");
    expect(JSON.stringify(pub)).not.toContain("abcdef");
  });

  it("빈 비밀값으로 저장하면 기존 값을 유지한다", () => {
    s.saveSettings({ anthropicApiKey: "sk-ant-abcdef1234" });
    s.saveSettings({ anthropicApiKey: "", byline: "홍길동" });
    expect(s.getSettings().anthropicApiKey).toBe("sk-ant-abcdef1234");
    expect(s.getSettings().byline).toBe("홍길동");
  });

  it("설정 여부를 알려 준다", () => {
    s.saveSettings({ anthropicApiKey: "k", mailAddress: "a@naver.com", mailPassword: "p" });
    expect(s.publicSettings().configured).toEqual({ mail: true, anthropic: true, naver: false });
  });
});
