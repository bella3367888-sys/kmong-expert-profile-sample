import { maskPII } from "./privacy";
import type { Source } from "./types";

/** Claude에 넘길 자료 묶음. 번호와 이름을 붙이고 연락처는 미리 가린다. */
export function formatSources(sources: Source[]): string {
  return sources
    .map((s) => `[자료 ${s.id}] ${s.label}${s.date ? ` (${s.date})` : ""}${s.truncated ? " — 앞부분만 포함" : ""}\n${maskPII(s.text)}`)
    .join("\n\n");
}
