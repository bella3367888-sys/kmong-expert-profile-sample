import type { Agency } from "./types";

export type AttachmentKind = "doc" | "photo" | "other";

export interface MailAttachment {
  fileName: string;
  mime: string;
  size: number;
  kind: AttachmentKind;
}

export function attachmentKind(fileName: string): AttachmentKind {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (["hwp", "hwpx", "pdf", "docx"].includes(ext)) return "doc";
  if (["jpg", "jpeg", "png", "gif"].includes(ext)) return "photo";
  return "other";
}

const PRESS_SUBJECT = /보도\s?자료|보도참고/;

export function matchAgency(from: string, agencies: Agency[]): string | null {
  const addr = from.trim().toLowerCase();
  const domain = addr.includes("@") ? addr.slice(addr.indexOf("@")) : "";
  for (const a of agencies) {
    for (const s of a.senders) {
      const key = s.trim().toLowerCase();
      if (!key) continue;
      if (key.startsWith("@") ? domain === key : addr === key) return a.id;
    }
  }
  return null;
}

export function isPressCandidate(
  m: { subject: string; from: string; attachments: MailAttachment[] },
  agencies: Agency[],
): boolean {
  return (
    PRESS_SUBJECT.test(m.subject) ||
    m.attachments.some((a) => a.kind === "doc") ||
    matchAgency(m.from, agencies) !== null
  );
}
