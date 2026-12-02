"use client";
import type { Draft, Sentence } from "@/lib/types";

const MARK = { ok: "✓", partial: "△", unsupported: "⚠" } as const;
const TITLE = { ok: "원문과 일치", partial: "일부만 확인됨", unsupported: "근거 확인 안 됨" } as const;

function SentenceView({ s, index, selected, onSelect }: { s: Sentence; index: number; selected: boolean; onSelect: (i: number) => void }) {
  const status = s.status ?? "none";
  const title = s.status ? `${TITLE[s.status]}${s.note ? ` — ${s.note}` : ""}` : "검증 전";
  return (
    <span
      data-sentence={index}
      className={`sentence${selected ? " selected" : ""}${s.status === "unsupported" ? " unsupported" : ""}`}
      title={title}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(index)}
      onKeyDown={(e) => { if (e.key === "Enter") onSelect(index); }}
    >
      {s.text}
      {s.sourceIds.length > 0 && <span className="badge">{s.sourceIds.map((id) => `[${id}]`).join("")}</span>}
      <span className="status" data-status={status}>{s.status ? MARK[s.status] : "·"}</span>{" "}
    </span>
  );
}

export default function DraftEditor({
  draft, editing, selected, onSelect, onChange,
}: {
  draft: Draft;
  editing: boolean;
  selected: number | null;
  onSelect: (i: number) => void;
  onChange: (d: Draft) => void;
}) {
  const all = [draft.lead, ...draft.body];
  const setSentence = (i: number, text: string) => {
    const next = all.map((s, j) => (j === i ? { text, sourceIds: s.sourceIds } : s));
    const [lead, ...body] = next;
    onChange({ ...draft, lead, body });
  };
  const remove = (i: number) => {
    const next = all.filter((_, j) => j !== i);
    if (!next.length) return;
    const [lead, ...body] = next;
    onChange({ ...draft, lead, body });
  };

  return (
    <div className="stack">
      <input className="headline-input" type="text" aria-label="제목" value={draft.headline} onChange={(e) => onChange({ ...draft, headline: e.target.value })} />
      <input type="text" aria-label="부제" value={draft.subhead} onChange={(e) => onChange({ ...draft, subhead: e.target.value })} />
      {editing ? (
        <div>
          {all.map((s, i) => (
            <div className="sentence-edit" key={i}>
              <textarea rows={2} value={s.text} aria-label={`문장 ${i + 1}`} onChange={(e) => setSentence(i, e.target.value)} />
              <span className="small muted" style={{ whiteSpace: "nowrap" }}>{s.sourceIds.map((id) => `[${id}]`).join("") || "출처 없음"}</span>
              <button type="button" onClick={() => remove(i)} aria-label={`문장 ${i + 1} 삭제`}>삭제</button>
            </div>
          ))}
        </div>
      ) : (
        <div>
          <p className="lead">
            <SentenceView s={draft.lead} index={0} selected={selected === 0} onSelect={onSelect} />
          </p>
          <p>
            {draft.body.map((s, i) => <SentenceView key={i} s={s} index={i + 1} selected={selected === i + 1} onSelect={onSelect} />)}
          </p>
        </div>
      )}
      {draft.checkItems.length > 0 && (
        <div className="banner small">
          <strong>확인 필요</strong>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{draft.checkItems.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      )}
      <p className="small muted">✓ 원문과 일치 · △ 일부만 확인 · ⚠ 근거 확인 안 됨 · 문장을 누르면 오른쪽 원문에서 근거를 표시합니다. 수정한 문장은 [다시 검증]을 눌러 확인하세요.</p>
    </div>
  );
}
