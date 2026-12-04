"use client";
import { useCallback, useEffect, useState } from "react";
import AdminTabs from "@/components/AdminTabs";
import { api, fmtTime, jsonInit } from "@/lib/client";
import type { CrawlStatus } from "@/lib/crawl/runner";

function failDays(since: string | null): number {
  return since ? Math.max(1, Math.ceil((Date.now() - new Date(since).getTime()) / 86400_000)) : 0;
}

export default function AdminCrawlPage() {
  const [rows, setRows] = useState<CrawlStatus[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<CrawlStatus[]>("/api/admin/crawl").then(setRows).catch((e) => setError((e as Error).message));
  }, []);
  useEffect(load, [load]);

  async function post(body: unknown, done: string) {
    setMsg("");
    setError("");
    try {
      await api("/api/admin/crawl", jsonInit("POST", body));
      setMsg(done);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const failing = rows.filter((r) => r.enabled && r.failSince);

  return (
    <div className="stack">
      <h1>운영자</h1>
      <AdminTabs current="crawl" />
      <div className="card row">
        <div>
          매일 7·10·13·14·16·19시에 켜 둔 기관의 홈페이지 보도자료를 모아요. 오후 2시 수집분은 &ldquo;2시 모음&rdquo;으로 묶여요.
          {failing.length > 0 && <b className="bad-text"> 수집 실패 {failing.length}곳</b>}
        </div>
        <div className="spacer" />
        <button className="primary" onClick={() => post({ run: true }, "수집을 시작했어요. 몇 분 뒤 새로고침해 보세요.")}>지금 수집</button>
      </div>
      {msg && <div className="muted small">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <div className="card">
        <table className="list">
          <thead>
            <tr><th>기관</th><th>상태</th><th>마지막 성공</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}>
                <td>
                  <b>{r.name}</b> <span className="muted small">{r.region}</span>
                  {!r.verified && <div className="muted small">{r.note}</div>}
                </td>
                <td>
                  {!r.enabled ? <span className="muted">꺼짐</span> : r.failSince ? <span className="bad-text">실패 {failDays(r.failSince)}일째</span> : r.lastOkAt ? <span className="ok-text">정상</span> : <span className="muted">아직 안 모음</span>}
                  {r.enabled && r.lastError && <div className="small bad-text crawl-error">{r.lastError}</div>}
                </td>
                <td className="small">{r.lastOkAt ? fmtTime(r.lastOkAt) : "-"}</td>
                <td className="row">
                  <button onClick={() => post({ code: r.code, enabled: !r.enabled }, r.enabled ? `${r.name} 수집을 껐어요.` : `${r.name} 수집을 켰어요.`)}>{r.enabled ? "끄기" : "켜기"}</button>
                  {r.enabled && <button onClick={() => post({ run: true, code: r.code }, `${r.name} 수집을 시작했어요.`)}>지금</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">&ldquo;확인 필요&rdquo; 기관은 해외에서 접속이 막혀 게시판 구조를 아직 확인하지 못한 곳이에요. 국내 서버에 올린 뒤 켜 보고, 실패하면 Claude에게 고쳐 달라고 요청하세요.</p>
    </div>
  );
}
