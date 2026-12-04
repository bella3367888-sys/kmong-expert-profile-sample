"use client";
import { useState } from "react";
import { api, jsonInit } from "@/lib/client";
import { useMe } from "@/lib/useMe";

export default function AccountPage() {
  const me = useMe();
  const [pw, setPw] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [leavePw, setLeavePw] = useState("");
  const [leaveError, setLeaveError] = useState("");
  if (!me) return <p className="muted">불러오는 중…</p>;
  const u = me.user;

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      await api("/api/account/password", jsonInit("POST", pw));
      setPw({ current: "", next: "" });
      setMsg("비밀번호를 바꿨어요.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function leave(e: React.FormEvent) {
    e.preventDefault();
    setLeaveError("");
    if (!confirm("탈퇴하면 내 기사·자료·메일·문체가 모두 지워지고 되돌릴 수 없어요. 탈퇴할까요?")) return;
    try {
      await api("/api/account", jsonInit("DELETE", { password: leavePw }));
      location.href = "/login";
    } catch (err) {
      setLeaveError((err as Error).message);
    }
  }

  return (
    <div className="stack narrow">
      <h1>내 정보</h1>
      <div className="card stack">
        <div><b>{u.name}</b> · {u.outlet}</div>
        <div className="muted small">{u.email} · 출입 지역: {u.regions.join(", ") || "없음"}</div>
        {me.mode !== "solo" && <div className="small">요금제: <b>{u.plan === "paid" ? "유료" : "무료"}</b></div>}
      </div>
      <div className="card stack">
        <h2>내 전용 수신 주소</h2>
        {u.inboxAddress ? (
          <>
            <div className="row">
              <code className="address">{u.inboxAddress}</code>
              <button onClick={async () => { await navigator.clipboard.writeText(u.inboxAddress!); setCopied(true); }}>{copied ? "복사했어요" : "주소 복사"}</button>
            </div>
            <p className="small">이 주소로 온 보도자료는 나만 보는 &ldquo;내 메일&rdquo;에 쌓여요. 네이버 메일에서 이렇게 설정하세요.</p>
            <ol className="small steps">
              <li>네이버 메일 → 왼쪽 아래 <b>환경설정</b> → <b>자동분류/전달</b> (또는 <b>메일 자동 전달</b>)</li>
              <li><b>전달할 주소</b>에 위 주소를 넣고 저장해요. 보도자료만 보내려면 &ldquo;제목에 보도자료 포함&rdquo; 같은 조건을 걸어도 돼요.</li>
              <li>네이버가 보내는 <b>전달 확인 메일</b>은 보도자료 화면의 &ldquo;기타 메일&rdquo;에 보여요. 거기 있는 확인 링크를 누르면 끝이에요.</li>
            </ol>
            <p className="muted small">메일 비밀번호는 받지 않아요. 보도자료가 아닌 메일은 7일 뒤 자동으로 지워져요.</p>
          </>
        ) : (
          <p className="muted small">전용 수신 주소는 서비스 준비가 끝나면 생겨요.</p>
        )}
      </div>
      <form className="card stack" onSubmit={changePw}>
        <h2>비밀번호 바꾸기</h2>
        <label className="field"><span>지금 비밀번호</span><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></label>
        <label className="field"><span>새 비밀번호 (8자 이상)</span><input type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></label>
        {error && <div className="error">{error}</div>}
        {msg && <div className="muted small">{msg}</div>}
        <div><button className="primary">바꾸기</button></div>
      </form>
      {u.role !== "admin" && (
        <form className="card stack" onSubmit={leave}>
          <h2>회원 탈퇴</h2>
          <p className="small muted">탈퇴하면 내 기사, 받은 메일 보도자료, 사진, 문체 자료가 모두 지워져요. 유료 정기결제도 함께 끝나요.</p>
          <label className="field"><span>비밀번호 확인</span><input type="password" autoComplete="current-password" value={leavePw} onChange={(e) => setLeavePw(e.target.value)} required /></label>
          {leaveError && <div className="error">{leaveError}</div>}
          <div><button className="danger">탈퇴하기</button></div>
        </form>
      )}
    </div>
  );
}
