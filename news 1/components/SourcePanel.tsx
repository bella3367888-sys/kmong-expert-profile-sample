"use client";
import { useEffect, useRef } from "react";
import { highlightPatterns, splitHighlights } from "@/lib/highlight";
import type { Source } from "@/lib/types";

const ORIGIN = { mail: "메일", upload: "올린 파일", paste: "붙여넣기", web: "기관 홈페이지" } as const;

export default function SourcePanel({ sources, activeIds, activeText }: { sources: Source[]; activeIds: number[]; activeText: string }) {
  const refs = useRef<Record<number, HTMLDivElement | null>>({});
  useEffect(() => {
    const first = activeIds[0];
    if (first != null) refs.current[first]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIds]);
  const patterns = activeText ? highlightPatterns(activeText) : [];
  return (
    <div>
      <h2>원문·근거 자료</h2>
      {sources.map((s) => {
        const active = activeIds.includes(s.id);
        return (
          <div key={s.id} ref={(el) => { refs.current[s.id] = el; }} data-source-id={s.id} className={`source${active ? " active" : ""}`}>
            <div className="row small">
              <strong>[{s.id}] {s.label}</strong>
              <span className="chip">{ORIGIN[s.origin]}</span>
              {s.date && <span className="muted">{s.date}</span>}
              {s.truncated && <span className="chip">앞부분만 사용</span>}
              {s.url && <a href={s.url} target="_blank" rel="noreferrer">원문 열기 ↗</a>}
            </div>
            <pre>
              {(active ? splitHighlights(s.text, patterns) : [{ text: s.text, hit: false }]).map((p, i) =>
                p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>,
              )}
            </pre>
          </div>
        );
      })}
    </div>
  );
}
