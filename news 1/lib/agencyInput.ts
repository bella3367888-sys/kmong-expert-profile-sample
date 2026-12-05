import { BadRequestError } from "./errors";
import type { Agency, AgencyCategory } from "./types";

const CATEGORIES: AgencyCategory[] = ["행정", "소방·안전", "경찰·법조", "금융", "의료", "노동", "수산·해양", "기타"];

const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);

export function parseAgency(body: Record<string, unknown>, id: string): Agency {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw new BadRequestError("출입처 이름을 입력하세요.");
  const category = CATEGORIES.includes(body.category as AgencyCategory) ? (body.category as AgencyCategory) : "기타";
  return { id, name, category, senders: list(body.senders), aliases: list(body.aliases) };
}
