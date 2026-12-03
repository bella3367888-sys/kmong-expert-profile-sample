"use client";
import { useEffect, useState } from "react";
import { api, jsonInit } from "@/lib/client";
import type { Agency, AgencyCategory } from "@/lib/types";

const CATEGORIES: AgencyCategory[] = ["행정", "소방·안전", "경찰·법조", "금융", "의료", "노동", "수산·해양", "기타"];
const EMPTY = { name: "", category: "기타" as AgencyCategory, senders: "", aliases: "" };
const split = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

export default function AgenciesPage() {
  const [list, setList] = useState<Agency[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = () => api<Agency[]>("/api/agencies").then(setList).catch((e) => setError((e as Error).message));
  useEffect(() => { load(); }, []);

  async function save() {
    setError("");
    try {
      const body = { name: form.name, category: form.category, senders: split(form.senders), aliases: split(form.aliases) };
      await api(editId ? `/api/agencies/${editId}` : "/api/agencies", jsonInit(editId ? "PUT" : "POST", body));
      setForm(EMPTY);
      setEditId(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function edit(a: Agency) {
    setEditId(a.id);
    setForm({ name: a.name, category: a.category, senders: a.senders.join(", "), aliases: a.aliases.join(", ") });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(a: Agency) {
    if (!confirm(`${a.name}을(를) 출입처 목록에서 지울까요?`)) return;
    await api(`/api/agencies/${a.id}`, { method: "DELETE" }).catch((e) => setError((e as Error).message));
    load();
  }

  return (
    <div className="stack">
      <h1>출입처</h1>
      <p className="small muted">보도자료를 보내는 메일 주소나 도메인(예: @mokpo.go.kr)을 적어 두면 보도자료함에서 출입처가 자동으로 표시됩니다.</p>
      <div className="card stack">
        <h2>{editId ? "출입처 고치기" : "출입처 추가"}</h2>
        <label className="field"><span>이름</span><input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="field">
          <span>분야</span>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as AgencyCategory })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>발신 메일 주소·도메인 (쉼표로 구분)</span><input type="text" value={form.senders} placeholder="press@mokpo.go.kr, @korea.kr" onChange={(e) => setForm({ ...form, senders: e.target.value })} /></label>
        <label className="field"><span>다른 이름 (쉼표로 구분)</span><input type="text" value={form.aliases} placeholder="목포해경" onChange={(e) => setForm({ ...form, aliases: e.target.value })} /></label>
        <div className="row">
          <button className="primary" onClick={save}>{editId ? "고친 내용 저장" : "추가"}</button>
          {editId && <button onClick={() => { setEditId(null); setForm(EMPTY); }}>취소</button>}
        </div>
        {error && <div className="error">{error}</div>}
      </div>
      <div className="card">
        <table className="list">
          <thead><tr><th>이름</th><th>분야</th><th>발신 주소</th><th /></tr></thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td>{a.name}{a.aliases.length > 0 && <div className="small muted">{a.aliases.join(", ")}</div>}</td>
                <td><span className="chip">{a.category}</span></td>
                <td className="small">{a.senders.join(", ") || <span className="muted">미등록</span>}</td>
                <td className="row"><button className="small" onClick={() => edit(a)}>고치기</button><button className="small" onClick={() => remove(a)}>지우기</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
