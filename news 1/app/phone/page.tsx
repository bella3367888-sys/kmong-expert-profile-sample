"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Phone = { enabled: boolean; urls: { kind: "wifi" | "tailscale"; url: string; qr: string }[] };

export default function PhonePage() {
  const [p, setP] = useState<Phone | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Phone>("/api/phone").then(setP).catch((e) => setError((e as Error).message)); }, []);

  return (
    <div className="stack narrow">
      <h1>핸드폰에서 쓰기</h1>
      {error && <div className="error">{error}</div>}
      {p && !p.enabled && (
        <div className="card">
          지금은 이 PC에서만 열리게 켜져 있어요. 바탕화면의 <b>기사 작성 도우미</b> 아이콘(또는 <code>START.bat</code>)으로 다시 켜면 핸드폰에서도 열려요.
        </div>
      )}
      {p?.enabled && p.urls.length === 0 && <div className="card">이 PC가 와이파이·인터넷에 연결돼 있지 않은 것 같아요.</div>}
      {p?.enabled && p.urls.length > 0 && <div><button onClick={() => { setP(null); api<Phone>("/api/phone").then(setP).catch((e) => setError((e as Error).message)); }}>새 QR 만들기</button></div>}
      {p?.urls.map((u) => (
        <div key={u.url} className="card stack phone-card">
          <div><b>{u.kind === "wifi" ? "같은 와이파이에서" : "밖에서 (Tailscale)"}</b></div>
          <div className="qr" dangerouslySetInnerHTML={{ __html: u.qr }} />
          <code className="address">{u.url}</code>
        </div>
      ))}
      <div className="card stack small">
        <b>처음 한 번만</b>
        <ol className="steps">
          <li>핸드폰이 <b>PC와 같은 와이파이</b>에 연결돼 있어야 해요.</li>
          <li>핸드폰 카메라로 위 QR 코드를 찍으면 <b>로그인 없이 바로</b> 열려요. 한 번 연결하면 1년 동안 그대로 쓸 수 있어요.</li>
          <li>QR 코드는 10분 동안 한 번만 쓸 수 있어요. 시간이 지났으면 위의 [새 QR 만들기]를 눌러요.</li>
          <li>PC에 &ldquo;Windows 보안 경고 — 방화벽&rdquo; 창이 뜨면 <b>개인 네트워크</b>에 체크하고 <b>허용</b>을 눌러요.</li>
          <li>핸드폰 브라우저 메뉴에서 <b>홈 화면에 추가</b>를 누르면 앱처럼 아이콘이 생겨요.</li>
        </ol>
        <b>집 밖(LTE·5G)에서도 쓰려면</b>
        <ol className="steps">
          <li>PC와 핸드폰에 <b>Tailscale</b>(무료) 앱을 깔고 같은 계정으로 로그인해요.</li>
          <li>이 화면을 새로고침하면 &ldquo;밖에서 (Tailscale)&rdquo; QR 코드가 생겨요. 그걸 찍으면 어디서든 열려요.</li>
        </ol>
        <p className="muted">PC가 켜져 있고 프로그램이 실행 중이어야 핸드폰에서 열려요. 같은 와이파이·Tailscale 밖의 사람은 접속할 수 없어요.</p>
      </div>
    </div>
  );
}
