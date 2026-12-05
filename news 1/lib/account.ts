import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { dataDir } from "./paths";

/** 회원과 그 회원의 개인 데이터를 모두 지운다 (설계서 6.1). 비용 기록(usage)은 내용이 없어 월 예산 계산용으로 남긴다. */
export function deleteAccount(userId: string): void {
  const db = getDb();
  const mailItems = db.prepare("SELECT id FROM press_items WHERE user_id = ?").all(userId) as { id: string }[];
  const email = (db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string } | undefined)?.email;
  db.transaction(() => {
    for (const t of ["articles", "press_items", "press_done", "other_mail", "style_profiles", "sessions", "reservations", "critique_sessions", "billing"]) {
      db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(userId);
    }
    db.prepare("DELETE FROM processed_mail WHERE substr(key, 1, ?) = ?").run(userId.length + 1, `${userId}:`);
    if (email) db.prepare("DELETE FROM login_failures WHERE email = ?").run(email);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  })();
  const base = path.resolve(dataDir());
  const rm = (p: string) => {
    const full = path.resolve(base, p);
    if (full.startsWith(base + path.sep)) fs.rmSync(full, { recursive: true, force: true });
  };
  rm(path.join("photos", userId));
  for (const { id } of mailItems) rm(path.join("press", id));
}
