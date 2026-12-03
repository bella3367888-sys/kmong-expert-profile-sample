"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import LengthPicker from "@/components/LengthPicker";
import PaidGate from "@/components/PaidGate";
import { api, jsonInit } from "@/lib/client";
import type { Issue } from "@/lib/critique/issues";
import type { Article, Length, Source } from "@/lib/types";

type SearchResult = { sessionId: string; sources: Source[]; issues: Issue[] };

function CritiqueFlow() {
  const router = useRouter();
  const [form, setForm] = useState({ agency: "", keywords: "", days: 30, tips: "", urls: "" });
  const [result, setResult] = useState<SearchResult | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [length, setLength] = useState<Length>("normal");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy("자료를 모으고 사안을 찾는 중… (1~2분)");
    setError("");
    setResult(null);
    setPick(null);
    try {
      setResult(await api<SearchResult>("/api/critique/search", jsonInit("POST", { ...form, urls: form.urls.split(/\s+/).filter(Boolean) })));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function draft() {
    if (!result || pick == null) return;
    setBusy("초안을 쓰고 원문과 대조하는 중… (1~2분)");
    setError("");
    try {
      const a = await api<Article>("/api/critique/draft", jsonInit("POST", { sessionId: result.sessionId, issueIndex: pick, length }));
      router.push(`/articles/${a.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  return (
    <div className="stack">
      <h1>지적기사</h1>
      <p className="muted small">기관 이름과 키워드를 넣으면 뉴스·블로그·카페 글과 기관 보도자료, 제보를 모아 지적할 만한 사안을 찾아요. 사안은 기자님이 고르고, 판단도 기자님이 해요.</p>

      <form className="card stack" onSubmit={search}>
        <h2>1. 무엇을 찾을까요</h2>
        <div className="row">
          <label className="field grow"><span>기관</span><input type="text" value={form.agency} onChange={(e) => setForm({ ...form, agency: e.target.value })} placeholder="예: 목포시, 목포소방서" required /></label>
          <label className="field grow"><span>키워드</span><input type="text" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="예: 버스정류장 온열의자" /></label>
          <label className="field">
            <span>기간</span>
            <select value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}>
              {[7, 30, 90, 180, 365].map((d) => <option key={d} value={d}>최근 {d}일</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>제보·메모 (선택)</span><textarea rows={3} value={form.tips} onChange={(e) => setForm({ ...form, tips: e.target.value })} placeholder="시민 제보나 취재 메모를 적어 주세요. 연락처는 자동으로 가려져요." /></label>
        <label className="field"><span>참고 주소 (선택, 띄어쓰기로 구분)</span><input type="text" value={form.urls} onChange={(e) => setForm({ ...form, urls: e.target.value })} /></label>
        <div><button className="primary" disabled={Boolean(busy)}>자료 찾기</button></div>
      </form>

      {busy && <p className="muted small">{busy}</p>}
      {error && <div className="error">{error}</div>}

      {result && (
        <section className="card stack">
          <h2>2. 사안 고르기</h2>
          {result.issues.length === 0 && <p className="muted">근거가 2건 이상인 사안을 찾지 못했어요. 키워드를 바꾸거나 기간을 늘려 보세요.</p>}
          {result.issues.map((it, i) => (
            <label key={i} className={`issue${pick === i ? " on" : ""}`}>
              <input type="radio" name="issue" checked={pick === i} onChange={() => setPick(i)} />
              <div>
                <div className="inbox-subject">{it.title}</div>
                <div className="small">{it.summary}</div>
                <div className="small muted">근거 {it.sourceIds.length}건 · {it.kinds.join(", ")}{it.latest && ` · 최근 ${it.latest}`}</div>
              </div>
            </label>
          ))}
          <details>
            <summary className="small">모은 자료 {result.sources.length}건 보기</summary>
            <ol className="small">{result.sources.map((s) => <li key={s.id}>{s.label}{s.date && ` (${s.date})`}</li>)}</ol>
          </details>
          {result.issues.length > 0 && (
            <div className="row">
              <LengthPicker value={length} onChange={setLength} />
              <span className="spacer" />
              <button className="primary" disabled={pick == null || Boolean(busy)} onClick={draft}>3. 이 사안으로 초안 쓰기</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function CritiquePage() {
  return (
    <PaidGate feature="critique">
      <CritiqueFlow />
    </PaidGate>
  );
}
