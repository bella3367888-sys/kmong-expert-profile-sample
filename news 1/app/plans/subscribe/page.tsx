"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Start = { clientKey: string; customerKey: string; amount: number; successUrl: string; failUrl: string };
type TossPayments = { requestBillingAuth: (method: "카드", opts: { customerKey: string; successUrl: string; failUrl: string }) => Promise<void> };

declare global {
  interface Window {
    TossPayments?: (clientKey: string) => TossPayments;
  }
}

const SDK = "https://js.tosspayments.com/v1/payment";

function loadSdk(): Promise<void> {
  if (window.TossPayments) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("결제 창을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요."));
    document.head.appendChild(s);
  });
}

export default function SubscribePage() {
  const [start, setStart] = useState<Start | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Start>("/api/billing/start").then(setStart).catch((e) => setError((e as Error).message)); }, []);

  async function open() {
    if (!start) return;
    setError("");
    try {
      await loadSdk();
      await window.TossPayments!(start.clientKey).requestBillingAuth("카드", { customerKey: start.customerKey, successUrl: start.successUrl, failUrl: start.failUrl });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack narrow">
      <h1>카드 등록</h1>
      {start && <p>월 <b>{start.amount.toLocaleString("ko-KR")}원</b>이 오늘 결제되고, 다음 달부터 같은 날짜에 자동으로 결제돼요. 언제든 해지할 수 있어요.</p>}
      {error && <div className="error">{error}</div>}
      <div><button className="primary" disabled={!start} onClick={open}>토스페이먼츠로 카드 등록</button></div>
      <p className="muted small">카드 정보는 토스페이먼츠가 보관해요. 이 서비스는 카드 번호를 받지 않아요.</p>
    </div>
  );
}
