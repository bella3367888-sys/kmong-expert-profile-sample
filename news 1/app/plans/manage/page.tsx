"use client";
import { useEffect, useState } from "react";
import { api, fmtTime, jsonInit } from "@/lib/client";

type Status = { status: string; nextChargeAt: string | null; amount: number };
const LABEL: Record<string, string> = { active: "정기결제 중", failed: "결제 실패 (카드를 확인해 주세요)", canceled: "해지 예약됨", ended: "종료", none: "등록 안 됨" };

export default function ManageBillingPage() {
  const [s, setS] = useState<Status | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const load = () => api<Status>("/api/billing/cancel").then(setS).catch((e) => setError((e as Error).message));
  useEffect(() => { load(); }, []);

  async function cancel() {
    if (!confirm("다음 결제부터 멈출까요? 이미 낸 기간이 끝날 때까지는 유료로 쓸 수 있어요.")) return;
    try {
      await api("/api/billing/cancel", jsonInit("POST", {}));
      setMsg("해지 예약했어요.");
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack narrow">
      <h1>결제 관리</h1>
      {s && (
        <>
          <div>상태: <b>{LABEL[s.status] ?? s.status}</b></div>
          {s.nextChargeAt && <div>{s.status === "canceled" ? "유료 이용 끝나는 날" : "다음 결제일"}: {fmtTime(s.nextChargeAt)}</div>}
          {s.amount > 0 && <div>월 {s.amount.toLocaleString("ko-KR")}원</div>}
          {(s.status === "active" || s.status === "failed") && <div><button onClick={cancel}>정기결제 해지</button></div>}
        </>
      )}
      {msg && <div className="muted small">{msg}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
