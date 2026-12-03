"use client";
import Link from "next/link";
import { AD_PREVIEW, CRITIQUE_PREVIEW } from "@/lib/previews";
import { useMe } from "@/lib/useMe";

/** 무료 사용자에게는 안내와 예시 결과, 유료 사용자에게는 실제 기능. */
export default function PaidGate({ feature, children }: { feature: "ad" | "critique"; children: React.ReactNode }) {
  const me = useMe();
  if (!me) return <p className="muted">불러오는 중…</p>;
  if (me.user.plan === "paid") return <>{children}</>;
  return (
    <div className="stack narrow">
      <div className="banner">
        <b>유료 기능이에요.</b> {feature === "ad" ? "업체가 보낸 광고 원고를 기사 형태로 다듬고, [광고] 표시와 과장 표현 점검까지 해 줘요." : "기관 관련 뉴스·블로그·카페 글과 제보를 모아 지적 사안을 찾고, 초안과 기관 질의서를 만들어 줘요."}
        <div style={{ marginTop: 8 }}><Link href="/plans" className="button primary">요금 안내 보기</Link></div>
      </div>
      <h2>이렇게 나와요 (예시)</h2>
      {feature === "ad" ? (
        <div className="card stack">
          <div className="small muted">{AD_PREVIEW.input}</div>
          <div className="headline-text">{AD_PREVIEW.output.label} {AD_PREVIEW.output.headline}</div>
          <p>{AD_PREVIEW.output.body}</p>
          <ul className="small">{AD_PREVIEW.output.checks.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      ) : (
        <div className="card stack">
          <div className="small muted">{CRITIQUE_PREVIEW.input}</div>
          <div className="small"><b>찾은 사안</b></div>
          <ul className="small">{CRITIQUE_PREVIEW.issues.map((i) => <li key={i.title}>{i.title} <span className="muted">({i.evidence})</span></li>)}</ul>
          <div className="headline-text">{CRITIQUE_PREVIEW.output.headline}</div>
          <p>{CRITIQUE_PREVIEW.output.body}</p>
          <div className="small"><b>기관 질의서</b></div>
          <ol className="small">{CRITIQUE_PREVIEW.output.questions.map((q) => <li key={q}>{q}</li>)}</ol>
        </div>
      )}
      <p className="muted small">예시는 가상의 업체·사안이에요.</p>
    </div>
  );
}
