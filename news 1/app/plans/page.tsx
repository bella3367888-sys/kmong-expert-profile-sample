"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useMe } from "@/lib/useMe";

type Plans = {
  free_daily_press: number; style_trials: number; paid_monthly_press: number; paid_monthly_ad: number; paid_monthly_critique: number;
  price_text: string; contact_text: string; price_krw: number; canPay: boolean;
};

export default function PlansPage() {
  const me = useMe();
  const [p, setP] = useState<Plans | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Plans>("/api/plans").then(setP).catch((e) => setError((e as Error).message)); }, []);
  if (error) return <div className="error">{error}</div>;
  if (!p || !me) return <p className="muted">불러오는 중…</p>;
  if (me.mode === "solo") return <div className="card narrow">지금은 혼자 쓰는 테스트 모드라서 요금제 없이 모든 기능을 쓸 수 있어요.</div>;
  const paid = me.user.plan === "paid";

  return (
    <div className="stack narrow">
      <h1>요금 안내</h1>
      <p>{p.price_text}</p>
      <div className="card">
        <table className="list plans">
          <thead><tr><th></th><th>무료</th><th>유료</th></tr></thead>
          <tbody>
            <tr><td>서남부권 보도자료 매일 모아 보기</td><td>✓</td><td>✓</td></tr>
            <tr><td>내 전용 수신 주소 (메일 보도자료)</td><td>✓</td><td>✓</td></tr>
            <tr><td>보도자료 기사 초안 + 원문 대조</td><td>하루 {p.free_daily_press}건 · 일반 기사체</td><td>한 달 {p.paid_monthly_press}건 · <b>내 문체로</b></td></tr>
            <tr><td>내 문체 버전</td><td>체험 {p.style_trials}회</td><td>✓ 모든 초안에 자동</td></tr>
            <tr><td>홍보기사 ([광고] 표시·과장 표현 점검)</td><td>예시만</td><td>한 달 {p.paid_monthly_ad}건</td></tr>
            <tr><td>지적기사 (자료 검색·사안 후보·질의서)</td><td>예시만</td><td>한 달 {p.paid_monthly_critique}건</td></tr>
          </tbody>
        </table>
      </div>
      {paid ? (
        <div className="card">지금 <b>유료</b>로 쓰고 있어요.{p.canPay && <> 결제 관리는 <a href="/plans/manage">여기</a>에서 해요.</>}</div>
      ) : p.canPay ? (
        <div className="card stack">
          <div>월 <b>{p.price_krw.toLocaleString("ko-KR")}원</b> · 카드로 매달 자동 결제돼요. 언제든 해지할 수 있어요.</div>
          <div><a className="button primary" href="/plans/subscribe">카드 등록하고 유료로 바꾸기</a></div>
        </div>
      ) : (
        <div className="card stack">
          <div><b>유료로 바꾸려면 운영자에게 문의해 주세요.</b> 확인 후 바로 바꿔 드려요.</div>
          {p.contact_text && <div>연락처: {p.contact_text}</div>}
        </div>
      )}
      <p className="muted small">모든 기사는 원문과 한 문장씩 대조해 ✓ △ ⚠로 표시돼요. 내 기사·자료는 나만 볼 수 있고 운영자도 열람하지 않아요.</p>
    </div>
  );
}
