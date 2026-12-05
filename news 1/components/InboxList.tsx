"use client";
import Link from "next/link";
import { fmtTime } from "@/lib/client";
import type { InboxItem } from "@/lib/mail";
import type { Agency } from "@/lib/types";

export interface InboxTarget {
  key: string;
  uid: number;
  attachment: string;
  agencyId: string | null;
  label: string;
}

export const BODY_ONLY = "(본문)";

export function targetsOf(item: InboxItem): InboxTarget[] {
  const docs = item.attachments.filter((a) => a.kind === "doc").map((a) => a.fileName);
  const names = docs.length ? docs : [BODY_ONLY];
  return names.map((n) => ({ key: `${item.uid}|${n}`, uid: item.uid, attachment: n, agencyId: item.agencyId, label: item.subject }));
}

export default function InboxList({
  items, agencies, selected, onToggle, failures,
}: {
  items: InboxItem[];
  agencies: Agency[];
  selected: Set<string>;
  onToggle: (key: string) => void;
  failures: Record<string, string>;
}) {
  const agencyName = (id: string | null) => agencies.find((a) => a.id === id)?.name;
  return (
    <div className="card">
      {items.map((item) => {
        const photos = item.attachments.filter((a) => a.kind === "photo").length;
        return (
          <div className="inbox-item" key={item.uid}>
            <div className="row small muted">
              {agencyName(item.agencyId) && <span className="chip">{agencyName(item.agencyId)}</span>}
              <span>{item.from}</span>
              <span className="spacer" />
              <span>{fmtTime(item.date)}</span>
            </div>
            <div className="inbox-subject">{item.subject || "(제목 없음)"}</div>
            {targetsOf(item).map((t) => {
              const done = item.processed[t.attachment];
              const id = `t-${t.key}`;
              return (
                <div key={t.key}>
                  <div className="inbox-file">
                    <input type="checkbox" id={id} checked={selected.has(t.key)} onChange={() => onToggle(t.key)} aria-label={`${item.subject} ${t.attachment}`} />
                    <label htmlFor={id}>{t.attachment === BODY_ONLY ? "메일 본문" : `📎 ${t.attachment}`}</label>
                    {done && <Link href={`/articles/${done}`} className="chip done">작성됨</Link>}
                    {photos > 0 && <span className="chip">사진 {photos}</span>}
                  </div>
                  {failures[t.key] && <div className="error small">{failures[t.key]}</div>}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
