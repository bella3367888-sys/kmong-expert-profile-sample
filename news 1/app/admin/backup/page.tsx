"use client";
import { useEffect, useState } from "react";
import AdminTabs from "@/components/AdminTabs";
import { api, fmtTime } from "@/lib/client";

type Status = { lastOkAt: string | null; lastError: string | null };

export default function AdminBackupPage() {
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Status>("/api/admin/backup").then(setS).catch((e) => setError((e as Error).message)); }, []);
  const stale = s?.lastOkAt ? Date.now() - new Date(s.lastOkAt).getTime() > 2 * 86400_000 : true;
  return (
    <div className="stack">
      <h1>운영자</h1>
      <AdminTabs current="backup" />
      {error && <div className="error">{error}</div>}
      {s && (
        <div className="card stack narrow">
          <div>마지막 백업: <b className={stale ? "bad-text" : "ok-text"}>{s.lastOkAt ? fmtTime(s.lastOkAt) : "아직 없음"}</b></div>
          {s.lastError && <div className="error small">최근 실패: {s.lastError}</div>}
          {stale && <p className="small">이틀 넘게 백업이 없어요. 서버에서 <code>sudo -u news bash deploy/backup.sh</code>를 실행해 보거나 Claude에게 확인을 요청하세요.</p>}
          <p className="muted small">백업은 매일 새벽 3시에 자동으로 만들어지고, 암호화돼서 14일치가 보관돼요. 복구 방법은 deploy/README.md에 있어요.</p>
        </div>
      )}
    </div>
  );
}
