"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import DropZone from "@/components/DropZone";
import LengthPicker from "@/components/LengthPicker";
import { api } from "@/lib/client";
import type { Agency, Article, Length } from "@/lib/types";

export default function UploadPage() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [length, setLength] = useState<Length>("normal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { api<Agency[]>("/api/agencies").then(setAgencies).catch(() => {}); }, []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      form.append("pasted", pasted);
      form.append("length", length);
      form.append("agencyId", agencyId);
      const a = await api<Article>("/api/articles", { method: "POST", body: form });
      router.push(`/articles/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>파일 올리기</h1>
      <p className="muted small">올린 문서와 붙여넣은 글을 모두 자료로 삼아 기사 한 건을 만듭니다.</p>
      <DropZone files={files} onChange={setFiles} />
      <label className="field">
        <span>또는 내용 붙여넣기</span>
        <textarea rows={8} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="보도자료 본문을 붙여넣으세요" />
      </label>
      <div className="row">
        <label className="row small">
          출입처
          <select value={agencyId} onChange={(e) => setAgencyId(e.target.value)} style={{ width: "auto", maxWidth: "100%" }}>
            <option value="">선택 안 함</option>
            {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <LengthPicker value={length} onChange={setLength} />
        <span className="spacer" />
        <button className="primary" onClick={submit} disabled={busy || (!files.length && !pasted.trim())}>
          {busy ? "작성 중… (1~2분)" : "기사 초안 만들기"}
        </button>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
