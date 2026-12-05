"use client";
import Link from "next/link";
import { useState } from "react";
import { api, jsonInit } from "@/lib/client";
import { REGIONS } from "@/lib/regions";

export default function SignupPage() {
  const [form, setForm] = useState({ email: "", password: "", name: "", outlet: "", phone: "" });
  const [regions, setRegions] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const toggle = (r: string) => setRegions((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { user } = await api<{ user: { status: string } }>("/api/auth/signup", jsonInit("POST", { ...form, regions }));
      location.href = user.status === "active" ? "/" : "/pending";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card stack auth-card" onSubmit={submit}>
      <h1>가입 신청</h1>
      <p className="muted small">서남부권 출입기자를 위한 서비스예요. 신청하시면 운영자가 확인한 뒤 승인해요.</p>
      <label className="field"><span>이메일</span><input type="email" autoComplete="email" value={form.email} onChange={set("email")} required /></label>
      <label className="field"><span>비밀번호 (8자 이상)</span><input type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={set("password")} required /></label>
      <label className="field"><span>이름</span><input type="text" value={form.name} onChange={set("name")} required /></label>
      <label className="field"><span>소속 매체</span><input type="text" value={form.outlet} onChange={set("outlet")} required /></label>
      <label className="field"><span>연락처</span><input type="text" inputMode="tel" value={form.phone} onChange={set("phone")} /></label>
      <fieldset className="field-set">
        <legend className="muted small">주 출입 지역 (여러 개 고를 수 있어요)</legend>
        <div className="row">
          {REGIONS.map((r) => (
            <button type="button" key={r} className={`chip-button${regions.includes(r) ? " on" : ""}`} aria-pressed={regions.includes(r)} onClick={() => toggle(r)}>{r}</button>
          ))}
        </div>
      </fieldset>
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? "신청 중…" : "가입 신청"}</button>
      <p className="muted small">이미 계정이 있으세요? <Link href="/login">로그인</Link></p>
      <p className="muted small">운영자는 회원의 기사·자료를 열람하지 않아요. 내 자료는 나만 볼 수 있어요.</p>
    </form>
  );
}
