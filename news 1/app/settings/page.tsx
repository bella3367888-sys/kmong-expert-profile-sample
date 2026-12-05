"use client";
import { useEffect, useState } from "react";
import { api, jsonInit } from "@/lib/client";
import type { PublicSettings } from "@/lib/settings";

export default function SettingsPage() {
  const [s, setS] = useState<PublicSettings | null>(null);
  const [form, setForm] = useState({ mailAddress: "", mailPassword: "", anthropicApiKey: "", byline: "", inboxDays: 3 });
  const [examples, setExamples] = useState<string[]>([]);
  const [newExample, setNewExample] = useState("");
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const apply = (p: PublicSettings) => {
    setS(p);
    setForm({ mailAddress: p.mailAddress, mailPassword: "", anthropicApiKey: "", byline: p.byline, inboxDays: p.inboxDays });
    setExamples(p.styleExamples);
  };
  useEffect(() => { api<PublicSettings>("/api/settings").then(apply).catch((e) => setError((e as Error).message)); }, []);

  async function save(extra: Partial<{ styleExamples: string[] }> = {}) {
    setError("");
    try {
      apply(await api<PublicSettings>("/api/settings", jsonInit("PUT", { ...form, styleExamples: examples, ...extra })));
      setMsg((m) => ({ ...m, save: "저장했습니다." }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function test(target: "mail" | "anthropic") {
    setMsg((m) => ({ ...m, [target]: "확인 중…" }));
    try {
      const r = await api<{ message: string }>("/api/settings/test", jsonInit("POST", { target }));
      setMsg((m) => ({ ...m, [target]: `✓ ${r.message}` }));
    } catch (e) {
      setMsg((m) => ({ ...m, [target]: `✗ ${(e as Error).message}` }));
    }
  }

  if (!s) return error ? <div className="error">{error}</div> : <p className="muted">불러오는 중…</p>;

  return (
    <div className="stack">
      <h1>설정</h1>
      <div className="card stack">
        <h2>네이버 메일</h2>
        <p className="small muted">
          네이버 메일 → 환경설정 → POP3/IMAP 설정에서 <strong>IMAP 사용</strong>을 켜세요. 2단계 인증을 쓰면 네이버 내정보 → 보안설정에서
          <strong> 애플리케이션 비밀번호</strong>를 만들어 아래에 넣으세요. 메일함은 읽기만 합니다.
        </p>
        <label className="field"><span>메일 주소</span><input type="email" value={form.mailAddress} onChange={(e) => setForm({ ...form, mailAddress: e.target.value })} /></label>
        <label className="field">
          <span>비밀번호 또는 앱 비밀번호 {s.mailPassword && `(저장됨: ${s.mailPassword})`}</span>
          <input type="password" value={form.mailPassword} placeholder={s.mailPassword ? "바꿀 때만 입력" : ""} onChange={(e) => setForm({ ...form, mailPassword: e.target.value })} autoComplete="new-password" />
        </label>
        <label className="field">
          <span>보도자료함 기본 기간 (일)</span>
          <input type="number" min={1} max={14} value={form.inboxDays} onChange={(e) => setForm({ ...form, inboxDays: Number(e.target.value) })} />
        </label>
        <div className="row"><button onClick={() => test("mail")}>메일 연결 확인</button><span className="small">{msg.mail}</span></div>
      </div>

      <div className="card stack">
        <h2>Claude API</h2>
        <p className="small muted">console.anthropic.com에서 API 키를 만들어 넣으세요. 사용한 만큼 요금이 나옵니다.</p>
        <label className="field">
          <span>API 키 {s.anthropicApiKey && `(저장됨: ${s.anthropicApiKey})`}</span>
          <input type="password" value={form.anthropicApiKey} placeholder={s.anthropicApiKey ? "바꿀 때만 입력" : "sk-ant-..."} onChange={(e) => setForm({ ...form, anthropicApiKey: e.target.value })} autoComplete="off" />
        </label>
        <div className="row"><button onClick={() => test("anthropic")}>키 확인</button><span className="small">{msg.anthropic}</span></div>
      </div>

      <div className="card stack">
        <h2>기자 정보와 문체</h2>
        <label className="field"><span>바이라인 이름</span><input type="text" value={form.byline} placeholder="홍길동" onChange={(e) => setForm({ ...form, byline: e.target.value })} /></label>
        <p className="small muted">
          직접 쓴 기사 3~10건을 붙여넣으면 그 문체(문장 길이, 어미, 숫자 표기)를 따라 씁니다. 예시의 내용은 기사에 쓰지 않습니다.
        </p>
        {examples.map((ex, i) => (
          <div key={i} className="row" style={{ alignItems: "flex-start" }}>
            <div className="small" style={{ flex: 1, minWidth: 0, whiteSpace: "pre-wrap", maxHeight: 90, overflow: "hidden" }}>{ex}</div>
            <button className="small" onClick={() => { const next = examples.filter((_, j) => j !== i); setExamples(next); save({ styleExamples: next }); }}>지우기</button>
          </div>
        ))}
        <textarea rows={5} value={newExample} placeholder="예시 기사 붙여넣기" onChange={(e) => setNewExample(e.target.value)} />
        <div className="row">
          <button disabled={!newExample.trim()} onClick={() => { const next = [...examples, newExample.trim()]; setExamples(next); setNewExample(""); save({ styleExamples: next }); }}>
            예시 추가 ({examples.length}건 저장됨)
          </button>
        </div>
      </div>

      <div className="row">
        <button className="primary" onClick={() => save()}>설정 저장</button>
        <span className="small muted">{msg.save}</span>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
