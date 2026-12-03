"use client";
import { useEffect, useState } from "react";
import { api, jsonInit } from "@/lib/client";
import type { StyleProfile, StyleSummary } from "@/lib/style";
import { useMe } from "@/lib/useMe";

const FIELDS: [keyof Omit<StyleSummary, "phrases">, string][] = [
  ["lead", "리드 쓰는 방식"],
  ["endings", "문장 끝맺음"],
  ["sentenceLength", "문장 길이·문단"],
  ["headline", "제목 다는 방식"],
  ["quotes", "인용 처리"],
  ["other", "그 밖의 표기 습관"],
];

export default function StylePage() {
  const me = useMe();
  const [samples, setSamples] = useState<string[]>(["", "", ""]);
  const [summary, setSummary] = useState<StyleSummary | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<StyleProfile>("/api/style").then((p) => {
      if (p.samples.length) setSamples(p.samples.length >= 3 ? p.samples : [...p.samples, ...Array(3 - p.samples.length).fill("")]);
      setSummary(p.summary);
    }).catch((e) => setError((e as Error).message));
  }, []);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setMsg("");
    setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  }

  const filled = samples.filter((s) => s.trim());
  const analyze = () => run("분석 중… (30초~1분)", async () => {
    const p = await api<StyleProfile>("/api/style", jsonInit("POST", { samples: filled }));
    setSummary(p.summary);
    setMsg("내 문체를 분석해 저장했어요. 아래 요약을 고쳐도 돼요.");
  });
  const saveSummary = () => run("저장 중…", async () => {
    await api("/api/style", jsonInit("PUT", { samples: filled, summary }));
    setMsg("저장했어요.");
  });

  const free = me?.user.plan === "free";

  return (
    <div className="stack narrow">
      <h1>내 문체</h1>
      <p>제가 쓴 기사를 3편 이상 넣어 두면, 초안이 제 기사처럼 나와요. 리드 쓰는 방식, 어미, 문장 길이, 자주 쓰는 표현을 따라 해요.</p>
      {free && <div className="banner small">무료 이용 중에는 보도자료 기사 화면의 <b>[내 문체로 비교해 보기]</b>로 {me?.usage?.styleTrialsLeft ?? 0}번 체험할 수 있어요. 유료로 바꾸면 모든 초안에 자동으로 적용돼요.</div>}
      <p className="muted small">넣은 기사는 나만 쓰는 자료예요. 다른 회원의 초안에는 절대 쓰이지 않고, 운영자도 볼 수 없어요.</p>

      <div className="card stack">
        <h2>내 기사 ({filled.length}편)</h2>
        {samples.map((s, i) => (
          <label key={i} className="field">
            <span>기사 {i + 1}</span>
            <textarea rows={6} value={s} onChange={(e) => setSamples(samples.map((x, j) => (j === i ? e.target.value : x)))} placeholder="지면에 나간 내 기사를 제목부터 끝까지 붙여넣으세요." />
          </label>
        ))}
        <div className="row">
          {samples.length < 20 && <button onClick={() => setSamples([...samples, ""])}>기사 칸 추가</button>}
          {samples.length > 3 && <button onClick={() => setSamples(samples.slice(0, -1))}>마지막 칸 빼기</button>}
          <span className="spacer" />
          <button className="primary" disabled={filled.length < 3 || Boolean(busy)} onClick={analyze}>문체 분석</button>
        </div>
        {filled.length < 3 && <p className="muted small">3편 이상 넣으면 분석할 수 있어요.</p>}
      </div>

      {busy && <p className="muted small">{busy}</p>}
      {msg && <p className="muted small">{msg}</p>}
      {error && <div className="error">{error}</div>}

      {summary && (
        <div className="card stack">
          <h2>내 문체 요약</h2>
          {FIELDS.map(([k, label]) => (
            <label key={k} className="field">
              <span>{label}</span>
              <input type="text" value={summary[k]} onChange={(e) => setSummary({ ...summary, [k]: e.target.value })} />
            </label>
          ))}
          <label className="field">
            <span>자주 쓰는 표현 (쉼표로 구분)</span>
            <input type="text" value={summary.phrases.join(", ")} onChange={(e) => setSummary({ ...summary, phrases: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
          </label>
          <div><button onClick={saveSummary} disabled={Boolean(busy)}>요약 저장</button></div>
        </div>
      )}
    </div>
  );
}
