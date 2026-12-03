"use client";
import { useCallback, useEffect, useState } from "react";
import AdminTabs from "@/components/AdminTabs";
import { api, fmtTime, jsonInit } from "@/lib/client";
import type { PlanConfig } from "@/lib/config";

type Row = {
  id: string; email: string; name: string; outlet: string; regions: string[]; phone: string; role: string;
  status: "pending" | "active" | "suspended"; plan: "free" | "paid"; createdAt: string; monthCostUsd: number; monthCount: number;
};

const STATUS_LABEL = { pending: "승인 대기", active: "이용 중", suspended: "정지" } as const;
const usd = (n: number) => `$${n.toFixed(2)}`;

export default function AdminPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [cfg, setCfg] = useState<PlanConfig | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ users: Row[]; monthTotalUsd: number }>("/api/admin/users")
      .then((r) => { setRows(r.users); setTotal(r.monthTotalUsd); })
      .catch((e) => setError((e as Error).message));
    api<PlanConfig>("/api/admin/config").then(setCfg).catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function update(id: string, patch: Partial<Pick<Row, "status" | "plan">>) {
    setError("");
    try {
      await api(`/api/admin/users/${id}`, jsonInit("PUT", patch));
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(r: Row) {
    if (!confirm(`${r.name}(${r.email}) 회원과 그 회원의 자료를 모두 지울까요? 되돌릴 수 없어요.`)) return;
    setError("");
    try {
      await api(`/api/admin/users/${r.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const pending = rows.filter((r) => r.status === "pending");
  const others = rows.filter((r) => r.status !== "pending");
  const cap = cfg?.monthly_cost_cap_usd ?? 0;

  return (
    <div className="stack">
      <h1>운영자</h1>
      <AdminTabs current="users" />
      {error && <div className="error">{error}</div>}
      <div className="card row">
        <div>이번 달 AI 비용 <b>{usd(total)}</b>{cap > 0 && <span className="muted"> / 상한 {usd(cap)} ({Math.round((total / cap) * 100)}%)</span>}</div>
        <div className="spacer" />
        <div className="muted small">회원 {rows.length}명 · 유료 {rows.filter((r) => r.plan === "paid").length}명</div>
      </div>
      <p className="muted small">운영자 화면에는 회원의 기사·자료 내용이 나오지 않아요. 사용 건수와 비용만 보여요.</p>

      <section className="card stack">
        <h2>승인 대기 {pending.length}명</h2>
        {pending.length === 0 && <p className="muted small">새 가입 신청이 없어요.</p>}
        {pending.map((r) => (
          <div key={r.id} className="row admin-row">
            <div className="grow">
              <b>{r.name}</b> · {r.outlet} <span className="muted small">({r.regions.join(", ")})</span>
              <div className="muted small">{r.email}{r.phone && ` · ${r.phone}`} · 신청 {fmtTime(r.createdAt)}</div>
            </div>
            <button className="primary" onClick={() => update(r.id, { status: "active" })}>승인</button>
            <button onClick={() => update(r.id, { status: "suspended" })}>거절</button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>회원</h2>
        <table className="list">
          <thead>
            <tr><th>이름·소속</th><th>상태</th><th>요금제</th><th>이번 달</th><th></th></tr>
          </thead>
          <tbody>
            {others.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name}</b> · {r.outlet}{r.role === "admin" && <span className="chip">운영자</span>}<div className="muted small">{r.email}</div></td>
                <td>{STATUS_LABEL[r.status]}</td>
                <td>
                  <select value={r.plan} onChange={(e) => update(r.id, { plan: e.target.value as Row["plan"] })} aria-label={`${r.name} 요금제`}>
                    <option value="free">무료</option>
                    <option value="paid">유료</option>
                  </select>
                </td>
                <td>{r.monthCount}건 · {usd(r.monthCostUsd)}</td>
                <td>
                  {r.role !== "admin" && (r.status === "active"
                    ? <button onClick={() => update(r.id, { status: "suspended" })}>정지</button>
                    : <button onClick={() => update(r.id, { status: "active" })}>다시 이용</button>)}
                  {r.role !== "admin" && <button className="danger" onClick={() => remove(r)}>삭제</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
