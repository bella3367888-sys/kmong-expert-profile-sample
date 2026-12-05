"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, jsonInit } from "@/lib/client";
import { refreshMe } from "@/lib/useMe";

export default function BillingSuccessPage() {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [error, setError] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const q = new URLSearchParams(location.search);
    api("/api/billing/success", jsonInit("POST", { authKey: q.get("authKey"), customerKey: q.get("customerKey") }))
      .then(async () => { await refreshMe(); setState("done"); })
      .catch((e) => { setError((e as Error).message); setState("error"); });
  }, []);

  return (
    <div className="card stack narrow">
      {state === "working" && <p>결제를 마무리하고 있어요…</p>}
      {state === "done" && (
        <>
          <h1>유료로 바뀌었어요</h1>
          <p>이제 모든 초안이 내 문체로 나오고, 홍보기사·지적기사를 쓸 수 있어요.</p>
          <div className="row"><Link className="button primary" href="/style">내 문체 등록하기</Link><Link className="button" href="/">보도자료로</Link></div>
        </>
      )}
      {state === "error" && (
        <>
          <h1>결제를 마치지 못했어요</h1>
          <div className="error">{error}</div>
          <Link href="/plans">요금 안내로 돌아가기</Link>
        </>
      )}
    </div>
  );
}
