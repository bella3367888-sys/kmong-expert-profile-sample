"use client";
import { api, jsonInit } from "@/lib/client";

export default function PendingPage() {
  async function logout() {
    await api("/api/auth/logout", jsonInit("POST", {})).catch(() => null);
    location.href = "/login";
  }
  return (
    <div className="card stack auth-card">
      <h1>승인을 기다리고 있어요</h1>
      <p>가입 신청이 접수됐어요. 운영자가 확인하고 승인하면 바로 쓸 수 있어요.</p>
      <p className="muted small">급하시면 운영자에게 연락해 주세요.</p>
      <div className="row"><button onClick={() => location.reload()}>다시 확인</button><button onClick={logout}>로그아웃</button></div>
    </div>
  );
}
