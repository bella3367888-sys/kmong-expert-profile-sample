import type { User } from "./users";

/** 화면에 내보내는 사용자 정보 (비밀번호 해시 없음). */
export type PublicUser = User & { inboxAddress: string | null };

export function publicUser(u: User): PublicUser {
  const domain = process.env.INBOUND_DOMAIN;
  return { ...u, inboxAddress: domain ? `${u.inboxToken}@${domain}` : null };
}
