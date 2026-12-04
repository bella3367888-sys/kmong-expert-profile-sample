"use client";
import Link from "next/link";
import { useState } from "react";
import { api, jsonInit } from "@/lib/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { user } = await api<{ user: { status: string } }>("/api/auth/login", jsonInit("POST", { email, password }));
      location.href = user.status === "active" ? "/" : "/pending";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const pairExpired = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pair") === "expired";
  return (
    <form className="card stack auth-card" onSubmit={submit}>
      <h1>로그인</h1>
      <p className="banner small">{pairExpired ? "연결 QR이 만료됐거나 이미 쓴 코드예요. " : ""}핸드폰이라면 PC 화면의 <b>더보기 → 📱 핸드폰에서 쓰기</b>에서 QR을 찍으면 로그인 없이 열려요.</p>
      <label className="field"><span>이메일</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="field"><span>비밀번호</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? "확인 중…" : "로그인"}</button>
      <p className="muted small">처음이세요? <Link href="/signup">가입 신청</Link></p>
    </form>
  );
}
