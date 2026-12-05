import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { useTempData, req, makeUser } from "./helpers";
const dir = useTempData();

const store = await import("@/lib/store");
const route = await import("@/app/api/admin/backup/route");

describe("백업 상태", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>;
  let member: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    store.resetForTests();
    fs.rmSync(path.join(dir, "backup-status.json"), { force: true });
    admin = await makeUser("admin@x.kr");
    member = await makeUser("m@x.kr");
  });

  it("상태 파일이 없으면 null", async () => {
    expect(await (await route.GET(req("/x", { cookie: admin.cookie }))).json()).toEqual({ lastOkAt: null, lastError: null });
  });

  it("상태 파일을 읽는다", async () => {
    fs.writeFileSync(path.join(dir, "backup-status.json"), JSON.stringify({ lastOkAt: "2026-12-03T19:00:00Z", lastError: null }));
    expect((await (await route.GET(req("/x", { cookie: admin.cookie }))).json()).lastOkAt).toBe("2026-12-03T19:00:00Z");
  });

  it("일반 회원은 403", async () => {
    expect((await route.GET(req("/x", { cookie: member.cookie }))).status).toBe(403);
  });

  it("배포 스크립트 문법이 맞다", () => {
    for (const f of ["install.sh", "update.sh", "backup.sh"]) execFileSync("bash", ["-n", path.join(__dirname, "..", "deploy", f)]);
  });
});

describe("설치 스크립트 (검토 반영)", () => {
  const sh = fs.readFileSync(path.join(__dirname, "..", "deploy", "install.sh"), "utf8");
  it("백업 로그는 news 계정이 쓸 수 있는 곳에, 시간은 한국 기준", () => {
    expect(sh).not.toMatch(/>>\s*\/var\/log\/news-backup\.log/);
    expect(sh).toContain("CRON_TZ=Asia/Seoul");
    expect(sh).toContain("timedatectl set-timezone Asia/Seoul");
  });
  it("운영자 이메일을 받아 .env에 넣는다", () => {
    expect(sh).toContain("ADMIN_EMAIL");
  });
});
