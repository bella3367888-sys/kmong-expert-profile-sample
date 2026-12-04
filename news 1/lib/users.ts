import { randomBytes, randomUUID } from "node:crypto";
import { getDb } from "./db";
import { BadRequestError } from "./httpErrors";
import { isSolo } from "./mode";
import { hashPassword } from "./password";

export type Role = "admin" | "member";
export type UserStatus = "pending" | "active" | "suspended";
export type Plan = "free" | "paid";

export interface User {
  id: string;
  email: string;
  name: string;
  outlet: string;
  regions: string[];
  phone: string;
  role: Role;
  status: UserStatus;
  plan: Plan;
  inboxToken: string;
  styleTrialsUsed: number;
  createdAt: string;
}

type Row = {
  id: string; email: string; pw_hash: string; name: string; outlet: string; regions_json: string; phone: string;
  role: Role; status: UserStatus; plan: Plan; inbox_token: string; style_trials_used: number; created_at: string;
};

function toUser(r: Row): User {
  return {
    id: r.id, email: r.email, name: r.name, outlet: r.outlet, regions: JSON.parse(r.regions_json) as string[],
    phone: r.phone, role: r.role, status: r.status, plan: r.plan, inboxToken: r.inbox_token,
    styleTrialsUsed: r.style_trials_used, createdAt: r.created_at,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function newInboxToken(): string {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

export interface SignupInput {
  email: string;
  password: string;
  name: string;
  outlet: string;
  regions: string[];
  phone: string;
}

export async function createUser(input: SignupInput): Promise<User> {
  const email = String(input.email ?? "").trim().toLowerCase();
  const name = String(input.name ?? "").trim();
  const outlet = String(input.outlet ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  const regions = Array.isArray(input.regions) ? input.regions.map((r) => String(r).trim()).filter(Boolean) : [];
  if (!EMAIL.test(email)) throw new BadRequestError("이메일 주소를 확인해 주세요.");
  if (String(input.password ?? "").length < 8) throw new BadRequestError("비밀번호는 8자 이상으로 정해 주세요.");
  if (!name || !outlet) throw new BadRequestError("이름과 소속 매체를 입력해 주세요.");
  if (findUserByEmail(email)) throw new BadRequestError("이미 가입된 이메일이에요.");
  if (isSolo() && (getDb().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n > 0) {
    throw new BadRequestError("지금은 혼자 쓰는 모드라서 추가 가입을 받지 않아요.");
  }
  const db = getDb();
  const pwHash = await hashPassword(String(input.password));
  const id = randomUUID();
  db.transaction(() => {
    // 운영자: ADMIN_EMAIL이 정해져 있으면 그 이메일만, 아니면(내 PC에서 쓸 때) 첫 가입자.
    const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
    const first = adminEmail
      ? email === adminEmail
      : (db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n === 0;
    let token = newInboxToken();
    while (db.prepare("SELECT 1 FROM users WHERE inbox_token = ?").get(token)) token = newInboxToken();
    db.prepare(
      `INSERT INTO users (id, email, pw_hash, name, outlet, regions_json, phone, role, status, plan, inbox_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, email, pwHash, name, outlet, JSON.stringify(regions), phone, first ? "admin" : "member", first ? "active" : "pending",
      first ? "paid" : "free", token, new Date().toISOString());
  })();
  return getUser(id)!;
}

/** 혼자 쓰는 모드의 사용자. 없으면 비밀번호 없는 운영자 계정을 만든다 (비밀번호 로그인은 안 됨). */
export function ensureSoloUser(): User {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users ORDER BY created_at LIMIT 1").get() as Row | undefined;
  if (row) return toUser(row);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, email, pw_hash, name, outlet, regions_json, phone, role, status, plan, inbox_token, created_at)
     VALUES (?, 'me@local', '!', '기자', '', '[]', '', 'admin', 'active', 'paid', ?, ?)`,
  ).run(id, newInboxToken(), new Date().toISOString());
  return getUser(id)!;
}

export function getUser(id: string): User | null {
  const r = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
  return r ? toUser(r) : null;
}

export function findUserByEmail(email: string): User | null {
  const r = getDb().prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase()) as Row | undefined;
  return r ? toUser(r) : null;
}

export function findUserByInboxToken(token: string): User | null {
  const r = getDb().prepare("SELECT * FROM users WHERE inbox_token = ?").get(token.trim().toLowerCase()) as Row | undefined;
  return r ? toUser(r) : null;
}

export function passwordHashOf(email: string): { id: string; hash: string } | null {
  const r = getDb().prepare("SELECT id, pw_hash FROM users WHERE email = ?").get(email.trim().toLowerCase()) as { id: string; pw_hash: string } | undefined;
  return r ? { id: r.id, hash: r.pw_hash } : null;
}

export function listUsers(): User[] {
  return (getDb().prepare("SELECT * FROM users ORDER BY created_at DESC").all() as Row[]).map(toUser);
}

export type UserPatch = Partial<Pick<User, "status" | "plan" | "name" | "outlet" | "regions" | "phone">>;

export function updateUser(id: string, patch: UserPatch): User | null {
  const cur = getUser(id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  getDb()
    .prepare("UPDATE users SET status = ?, plan = ?, name = ?, outlet = ?, regions_json = ?, phone = ? WHERE id = ?")
    .run(next.status, next.plan, next.name, next.outlet, JSON.stringify(next.regions), next.phone, id);
  return getUser(id);
}

export async function setPassword(id: string, password: string): Promise<void> {
  if (password.length < 8) throw new BadRequestError("비밀번호는 8자 이상으로 정해 주세요.");
  getDb().prepare("UPDATE users SET pw_hash = ? WHERE id = ?").run(await hashPassword(password), id);
}
