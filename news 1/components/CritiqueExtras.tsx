"use client";
import { useState } from "react";
import type { Draft } from "@/lib/types";

/** 지적기사: 기관 질의서와 추가 취재 목록. */
export default function CritiqueExtras({ draft }: { draft: Draft }) {
  const [msg, setMsg] = useState("");
  const qs = draft.agencyQuestions ?? [];
  const fu = draft.followUps ?? [];
  if (!qs.length && !fu.length) return null;
  async function copyQuestions() {
    await navigator.clipboard.writeText(qs.map((q, i) => `${i + 1}. ${q}`).join("\n"));
    setMsg("질의서를 복사했어요.");
  }
  return (
    <section className="card stack" aria-label="기관 질의서">
      {qs.length > 0 && (
        <>
          <div className="row"><h2 style={{ margin: 0 }}>반론 질문 (출고 전 전화 확인 필수)</h2><span className="spacer" /><button onClick={copyQuestions}>질의서 복사</button>{msg && <span className="small muted">{msg}</span>}</div>
          <ol>{qs.map((q) => <li key={q}>{q}</li>)}</ol>
        </>
      )}
      {fu.length > 0 && (
        <>
          <h2>추가 취재</h2>
          <ul>{fu.map((f) => <li key={f}>{f}</li>)}</ul>
        </>
      )}
      <p className="muted small">기사 끝의 &ldquo;[반론 — 출고 전 전화 확인 필수]&rdquo; 자리는 기관 답변을 받은 뒤 문장 편집으로 채워 주세요. 익명 관계자 인용은 넣지 않았어요 — 실제 취재한 발언만 넣어 주세요.</p>
    </section>
  );
}
