"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, fmtTime, KIND_LABEL } from "@/lib/client";
import type { ArticleKind } from "@/lib/types";

type Row = { id: string; kind: ArticleKind; title: string; createdAt: string };

export default function ArticlesPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const load = () => api<Row[]>("/api/articles").then(setRows).catch((e) => setError((e as Error).message));
  useEffect(() => { load(); }, []);

  async function remove(id: string) {
    if (!confirm("이 기사를 지울까요? 되돌릴 수 없습니다.")) return;
    await api(`/api/articles/${id}`, { method: "DELETE" }).catch((e) => setError((e as Error).message));
    load();
  }

  return (
    <div className="stack">
      <h1>저장된 기사</h1>
      {error && <div className="error">{error}</div>}
      {rows && rows.length === 0 && <p className="muted">아직 저장된 기사가 없습니다.</p>}
      {rows && rows.length > 0 && (
        <div className="card">
          <table className="list">
            <thead><tr><th>종류</th><th>제목</th><th>만든 시각</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><span className="chip">{KIND_LABEL[r.kind]}</span></td>
                  <td><Link href={`/articles/${r.id}`}>{r.title}</Link></td>
                  <td className="small muted">{fmtTime(r.createdAt)}</td>
                  <td><button className="small" onClick={() => remove(r.id)}>지우기</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
