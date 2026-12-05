import { spawn, type ChildProcess } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

let proc: ChildProcess | undefined;
export const PORT = 3123;

export async function setup() {
  const busy = await fetch(`http://127.0.0.1:${PORT}/login`).then(() => true, () => false);
  if (busy) throw new Error(`포트 ${PORT}에 이미 서버가 떠 있습니다. 남은 next-server를 끄고 다시 실행하세요.`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-e2e-"));
  proc = spawn(process.execPath, [path.resolve(__dirname, "../../node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    detached: true,
    cwd: path.resolve(__dirname, "../.."),
    env: { ...process.env, NW_DB_PATH: path.join(dir, "e.db"), NW_SETTINGS_PATH: path.join(dir, "s.json"), NW_DATA_DIR: dir, NW_SCHEDULER: "off", NW_MODE: "service" },
    stdio: "ignore",
  });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/login`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("next start 서버가 뜨지 않았습니다 (먼저 npm run build 필요)");
}

export async function teardown() {
  if (proc?.pid) {
    try { process.kill(-proc.pid, "SIGTERM"); } catch {}
  }
}
