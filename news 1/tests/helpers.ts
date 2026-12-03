import os from "node:os";
import path from "node:path";
import fs from "node:fs";

/** 테스트마다 별도 데이터 폴더를 쓴다. 가장 먼저 import해야 한다. */
export function useTempData(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nw-"));
  process.env.NW_DB_PATH = path.join(dir, "t.db");
  process.env.NW_SETTINGS_PATH = path.join(dir, "s.json");
  process.env.NW_DATA_DIR = dir;
  return dir;
}

export function req(url: string, init: RequestInit & { cookie?: string; json?: unknown } = {}): Request {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.json);
  }
  return new Request(new URL(url, "http://localhost").toString(), { ...init, headers, body });
}

export function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  return set.split(";")[0];
}
