"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import DropZone from "@/components/DropZone";
import LengthPicker from "@/components/LengthPicker";
import PaidGate from "@/components/PaidGate";
import { api } from "@/lib/client";
import type { Article, Length } from "@/lib/types";

const LABELS = ["[광고]", "[기획]", "[AD]"];

function AdForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [memo, setMemo] = useState("");
  const [label, setLabel] = useState("[광고]");
  const [medical, setMedical] = useState(false);
  const [length, setLength] = useState<Length>("normal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      form.append("pasted", pasted);
      form.append("memo", memo);
      form.append("label", label);
      form.append("medical", medical ? "1" : "0");
      form.append("length", length);
      const a = await api<Article>("/api/ad", { method: "POST", body: form });
      router.push(`/articles/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>홍보기사</h1>
      <p className="muted small">업체가 보낸 광고 원고를 기사 형태로 다듬어요. 원고에 없는 가격·효과·수상 내용은 쓰지 않고, 과장 표현은 &ldquo;확인 필요&rdquo;에 모아 보여 줘요.</p>
      <DropZone files={files} onChange={setFiles} />
      <label className="field">
        <span>또는 광고 원고 붙여넣기</span>
        <textarea rows={8} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="업체가 보낸 원고를 붙여넣으세요" />
      </label>
      <label className="field">
        <span>강조할 점 (선택)</span>
        <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 개업 할인 기간을 앞에" />
      </label>
      <div className="row">
        <label className="row small">
          표시 문구
          <select value={label} onChange={(e) => setLabel(e.target.value)} style={{ width: "auto" }}>
            {LABELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="row small"><input type="checkbox" checked={medical} onChange={(e) => setMedical(e.target.checked)} /> 병원·의원 광고</label>
        <LengthPicker value={length} onChange={setLength} />
        <span className="spacer" />
        <button className="primary" onClick={submit} disabled={busy || (!files.length && !pasted.trim())}>{busy ? "작성 중… (1~2분)" : "홍보기사 만들기"}</button>
      </div>
      {error && <div className="error">{error}</div>}
      <p className="muted small">제목 앞에 고른 표시 문구가 항상 붙어요. 복사·워드 저장에도 함께 들어가요.</p>
    </div>
  );
}

export default function AdNewPage() {
  return (
    <PaidGate feature="ad">
      <AdForm />
    </PaidGate>
  );
}
