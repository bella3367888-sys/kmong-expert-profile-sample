import { randomUUID } from "node:crypto";
import { getDb } from "../db";
import type { Source } from "../types";
import type { CritiqueInput } from "./gather";
import type { Issue } from "./issues";

export interface CritiqueSession {
  input: CritiqueInput;
  sources: Source[];
  issues: Issue[];
}

export function saveSession(userId: string, s: CritiqueSession): string {
  const id = randomUUID();
  getDb().prepare("INSERT INTO critique_sessions (id, user_id, json, created_at) VALUES (?, ?, ?, ?)").run(id, userId, JSON.stringify(s), new Date().toISOString());
  return id;
}

export function getSession(userId: string, id: string): CritiqueSession | null {
  const r = getDb().prepare("SELECT json FROM critique_sessions WHERE id = ? AND user_id = ?").get(id, userId) as { json: string } | undefined;
  return r ? (JSON.parse(r.json) as CritiqueSession) : null;
}
