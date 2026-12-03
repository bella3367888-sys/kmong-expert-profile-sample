"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import CompareView from "@/components/CompareView";
import CritiqueExtras from "@/components/CritiqueExtras";
import DraftEditor from "@/components/DraftEditor";
import PhotoStrip from "@/components/PhotoStrip";
import SourcePanel from "@/components/SourcePanel";
import { api, jsonInit, KIND_LABEL, LENGTH_LABEL } from "@/lib/client";
import { formatArticleText } from "@/lib/formatText";
import { loadMe, refreshMe, type Me } from "@/lib/useMe";
import type { Article, Draft } from "@/lib/types";

export default function ArticlePage() {
  const { id } = useParams<{ id: string }>();
  const [article, setArticle] = useState<Article | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [byline, setByline] = useState("");
  const [tab, setTab] = useState<"draft" | "sources">("draft");
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<Article>(`/api/articles/${id}`)
      .then((a) => { setArticle(a); setDraft(a.draft); })
      .catch((e) => setError((e as Error).message));
    loadMe().then((m) => { setMe(m); setByline(m?.user.name ?? ""); });
  }, [id]);

  async function copy(withMarks: boolean) {
    if (!article || !draft) return;
    await navigator.clipboard.writeText(formatArticleText({ ...article, draft }, { withMarks, byline }));
    setMsg(withMarks ? "검토용으로 복사했어요." : "송고용으로 복사했어요.");
  }

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    setMsg("");
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  }

  const save = () => run("저장 중…", async () => {
    const a = await api<Article>(`/api/articles/${id}`, jsonInit("PUT", { draft, title: draft?.headline || article?.title }));
    setArticle(a);
    setMsg("저장했습니다.");
  });
  const reverify = () => run("검증 중…", async () => {
    const a = await api<Article>(`/api/articles/${id}/verify`, jsonInit("POST", { draft }));
    setArticle(a);
    setDraft(a.draft);
    setEditing(false);
    setMsg("다시 검증했습니다.");
  });

  const compare = () => run("내 문체 버전을 만드는 중… (1~2분)", async () => {
    const a = await api<Article>(`/api/articles/${id}/style-preview`, jsonInit("POST", {}));
    setArticle(a);
    setMe(await refreshMe());
    setMsg("내 문체 버전을 만들었어요. 아래에서 비교해 보세요.");
  });
  const adopt = () => {
    if (!article?.styleDraft) return;
    setDraft(article.styleDraft);
    setMsg("내 문체 버전으로 바꿨어요. 저장을 눌러야 남아요.");
  };

  if (error && !article) return <div className="error">{error}</div>;
  if (!article || !draft) return <p className="muted">불러오는 중…</p>;

  const all = [draft.lead, ...draft.body];
  const active = selected != null ? all[selected] : null;
  const unsupported = all.filter((s) => s.status === "unsupported").length;

  return (
    <div className="stack">
      <div className="row small muted">
        <Link href="/articles">← 저장된 기사</Link>
        <span className="chip">{KIND_LABEL[article.kind]}</span>
        {article.kind === "ad" && article.label && <span className="chip label-chip" title="제목 앞에 붙는 표시 문구">{article.label}</span>}
        <span className="chip">{LENGTH_LABEL[article.length]}</span>
        {unsupported > 0 && <span className="chip" style={{ color: "var(--bad)", borderColor: "var(--bad)" }}>⚠ {unsupported}문장 확인 필요</span>}
      </div>
      <div className="tabs" role="tablist" aria-label="보기 전환">
        <button role="tab" aria-selected={tab === "draft"} onClick={() => setTab("draft")}>기사</button>
        <button role="tab" aria-selected={tab === "sources"} onClick={() => setTab("sources")}>원문</button>
      </div>
      <div className="work" data-tab={tab}>
        <div className="stack">
          <div className="card">
            <DraftEditor draft={draft} editing={editing} selected={selected} onSelect={setSelected} onChange={setDraft} />
          </div>
          <div className="row" data-toolbar>
            <button onClick={() => setEditing((v) => !v)}>{editing ? "편집 끝내기" : "문장 편집"}</button>
            <button onClick={reverify} disabled={Boolean(busy)}>다시 검증</button>
            <button className="primary" onClick={save} disabled={Boolean(busy)}>저장</button>
            <button onClick={async () => { await save(); window.location.href = `/api/articles/${article.id}/export?format=docx`; }} disabled={Boolean(busy)}>워드 저장</button>
            <button onClick={() => copy(false)}>복사(송고용)</button>
            <button onClick={() => copy(true)}>복사(검토용)</button>
            {article.kind === "press" && (
              <button onClick={compare} disabled={Boolean(busy) || (me?.user.plan === "free" && (me?.usage?.styleTrialsLeft ?? 0) <= 0)}>
                내 문체로 비교해 보기{me?.user.plan === "free" ? ` (체험 ${me?.usage?.styleTrialsLeft ?? 0}회 남음)` : ""}
              </button>
            )}
            {busy && <span className="small muted">{busy}</span>}
            {msg && <span className="small muted">{msg}</span>}
          </div>
          {error && <div className="error">{error}</div>}
          {article.kind === "critique" && <CritiqueExtras draft={draft} />}
          {article.styleDraft && <CompareView base={draft} styled={article.styleDraft} free={me?.user.plan === "free"} onAdopt={adopt} />}
          <PhotoStrip articleId={article.id} photos={article.photos} />
        </div>
        <div className="sources">
          <SourcePanel sources={article.sources} activeIds={active?.sourceIds ?? []} activeText={active?.text ?? ""} />
        </div>
      </div>
    </div>
  );
}
