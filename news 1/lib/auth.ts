import { createHash, randomBytes } from "node:crypto";
import { getDb } from "./db";
import { ForbiddenError, TooManyError, UnauthorizedError } from "./httpErrors";
import { verifyPassword } from "./password";
import { getUser, passwordHashOf, type User } from "./users";

export { hashPassword, verifyPassword } from "./password";
export { ForbiddenError, TooManyError, UnauthorizedError };

export const SESSION_COOKIE = "nw_session";
const SESSION_DAYS = 30;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function createSession(userId: string): string {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  getDb().prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha256(token), userId, expires);
  return token;
}

export function destroySession(token: string): void {
  getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function isSecure(): boolean {
  return (process.env.APP_URL ?? "").startsWith("https://");
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${isSecure() ? "; Secure" : ""}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecure() ? "; Secure" : ""}`;
}

export function tokenFromRequest(req: Request): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) return v.join("=") || null;
  }
  return null;
}

export function userFromRequest(req: Request): User | null {
  const token = tokenFromRequest(req);
  if (!token) return null;
  const row = getDb().prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?").get(sha256(token)) as
    | { user_id: string; expires_at: string }
    | undefined;
  if (!row || row.expires_at < new Date().toISOString()) return null;
  return getUser(row.user_id);
}

export function requireUser(req: Request, opts: { allowPending?: boolean } = {}): User {
  const user = userFromRequest(req);
  if (!user) throw new UnauthorizedError();
  if (user.status === "suspended") throw new ForbiddenError("이용이 정지된 계정이에요. 운영자에게 문의해 주세요.");
  if (user.status === "pending" && !opts.allowPending) throw new ForbiddenError("운영자 승인을 기다리고 있어요. 승인되면 바로 쓸 수 있어요.");
  return user;
}

export function requireAdmin(req: Request): User {
  const user = requireUser(req);
  if (user.role !== "admin") throw new ForbiddenError("운영자만 쓸 수 있는 기능이에요.");
  return user;
}

/** 이메일·비밀번호 확인. 15분에 5번 넘게 틀리면 잠시 막는다. */
export async function login(email: string, password: string): Promise<User> {
  const key = String(email ?? "").trim().toLowerCase();
  const db = getDb();
  const since = new Date(Date.now() - FAILURE_WINDOW_MS).toISOString();
  db.prepare("DELETE FROM login_failures WHERE at < ?").run(since);
  const fails = (db.prepare("SELECT COUNT(*) AS n FROM login_failures WHERE email = ?").get(key) as { n: number }).n;
  if (fails >= MAX_FAILURES) throw new TooManyError();
  const rec = passwordHashOf(key);
  if (!rec || !(await verifyPassword(String(password ?? ""), rec.hash))) {
    db.prepare("INSERT INTO login_failures (email, at) VALUES (?, ?)").run(key, new Date().toISOString());
    throw new UnauthorizedError("이메일 또는 비밀번호가 맞지 않아요.");
  }
  db.prepare("DELETE FROM login_failures WHERE email = ?").run(key);
  return getUser(rec.id)!;
}
