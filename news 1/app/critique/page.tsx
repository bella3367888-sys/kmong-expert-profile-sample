"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PaidGate from "@/components/PaidGate";
import StyleCard from "@/components/StyleCard";
import { api, jsonInit } from "@/lib/client";
import type { Article } from "@/lib/types";

type AutoResult = { article: Article; otherIssues: { title: string; summary: string }[]; sessionId: string };

const EXAMPLES = ["목포수협", "신안군", "목포시", "무안군", "목포해양경찰서"];

function CritiqueSimple() {
  const router = useRouter();
  const [target, setTarget] = useState("");
  const [keywords, setKeywords] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<AutoResult | null>(null);

  async function make(e?: React.FormEvent) {
    e?.preventDefault();
    if (!target.trim()) return;
    setBusy("의회 회의록·감사 결과·재정 공시·조합 공시·국감 자료를 찾고 초안을 쓰는 중이에요… (2~5분)");
    setError("");
    setResult(null);
    try {
      setResult(await api<AutoResult>("/api/critique/auto", jsonInit("POST", { target, keywords })));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function other(i: number) {
    if (!result) return;
    setBusy("이 사안으로 초안을 쓰는 중이에요… (1~2분)");
    setError("");
    try {
      const a = await api<Article>("/api/critique/draft", jsonInit("POST", { sessionId: result.sessionId, issueIndex: i + 1, length: "normal" }));
      router.push(`/articles/${a.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  return (
    <div className="stack narrow">
      <h1>지적기사</h1>
      <StyleCard />
      <form className="card stack" onSubmit={make}>
        <label className="field">
          <span>지자체나 출입처 이름</span>
          <input type="text" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="예: 목포수협" autoFocus />
        </label>
        <div className="row small">
          {EXAMPLES.map((x) => <button type="button" key={x} className="chip-button" onClick={() => setTarget(x)}>{x}</button>)}
        </div>
        <label className="field">
          <span>키워드 (선택)</span>
          <input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="예: 대출, 연도교 분담금" />
        </label>
        <div><button className="primary" disabled={!target.trim() || Boolean(busy)}>지적기사 만들기</button></div>
        <p className="muted small">언론 기사는 쓰지 않고 공식 기록(의회·감사·재정 공시·조합 경영·제재 공시·국감·계약 정보)에서만 근거를 찾아요. 초안 끝에는 반론 질문이 붙고, 반론 취재 전에는 출고하지 마세요.</p>
      </form>

      {busy && <div className="card muted">{busy}</div>}
      {error && <div className="error">{error}</div>}

      {result && (
        <div className="card stack">
          <div className="small muted">초안을 만들었어요</div>
          <div className="headline-text">{result.article.draft?.headline}</div>
          <div className="small">근거 기록 {result.article.sources.length}건 · 반론 질문 {result.article.draft?.agencyQuestions?.length ?? 0}개</div>
          <div><Link className="button primary" href={`/articles/${result.article.id}`}>초안 열기 (원문 대조·편집)</Link></div>
          {result.otherIssues.length > 0 && (
            <>
              <div className="small muted" style={{ marginTop: 8 }}>다른 사안도 찾았어요</div>
              {result.otherIssues.map((it, i) => (
                <div key={i} className="row admin-row">
                  <div className="grow"><b>{it.title}</b><div className="small muted">{it.summary}</div></div>
                  <button onClick={() => other(i)} disabled={Boolean(busy)}>이 사안으로 쓰기</button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function CritiquePage() {
  return (
    <PaidGate feature="critique">
      <CritiqueSimple />
    </PaidGate>
  );
}
