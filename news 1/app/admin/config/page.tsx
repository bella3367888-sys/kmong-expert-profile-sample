"use client";
import { useEffect, useState } from "react";
import AdminTabs from "@/components/AdminTabs";
import { api, jsonInit } from "@/lib/client";
import type { PlanConfig } from "@/lib/config";

const NUMBERS: [keyof PlanConfig, string, string][] = [
  ["free_daily_press", "무료: 하루 보도자료 기사", "건"],
  ["style_trials", "무료: 내 문체 체험 (계정당)", "회"],
  ["paid_monthly_press", "유료: 한 달 보도자료 기사", "건"],
  ["paid_monthly_ad", "유료: 한 달 홍보기사", "건"],
  ["paid_monthly_critique", "유료: 한 달 지적기사", "건"],
  ["monthly_cost_cap_usd", "한 달 AI 비용 상한 (넘으면 무료 기능 멈춤)", "달러"],
  ["price_krw", "월 이용료 (0이면 카드 결제 버튼 숨김)", "원"],
];

export default function AdminConfigPage() {
  const [cfg, setCfg] = useState<PlanConfig | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<PlanConfig>("/api/admin/config").then(setCfg).catch((e) => setError((e as Error).message)); }, []);
  if (!cfg) return error ? <div className="error">{error}</div> : <p className="muted">불러오는 중…</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      setCfg(await api<PlanConfig>("/api/admin/config", jsonInit("PUT", cfg)));
      setMsg("저장했어요.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="stack">
      <h1>운영자</h1>
      <AdminTabs current="config" />
      <form className="card stack narrow" onSubmit={save}>
        <h2>요금제 값</h2>
        {NUMBERS.map(([k, label, unit]) => (
          <label key={k} className="field">
            <span>{label} ({unit})</span>
            <input type="number" min={0} value={cfg[k] as number} onChange={(e) => setCfg({ ...cfg, [k]: Number(e.target.value) })} />
          </label>
        ))}
        <label className="field"><span>요금 안내 문구 (요금 안내 화면에 보여요)</span><input type="text" value={cfg.price_text} onChange={(e) => setCfg({ ...cfg, price_text: e.target.value })} /></label>
        <label className="field"><span>문의 연락처 (결제 전 &ldquo;운영자에게 문의&rdquo; 버튼에 보여요)</span><input type="text" value={cfg.contact_text} onChange={(e) => setCfg({ ...cfg, contact_text: e.target.value })} /></label>
        {error && <div className="error">{error}</div>}
        {msg && <div className="muted small">{msg}</div>}
        <div><button className="primary">저장</button></div>
      </form>
    </div>
  );
}
