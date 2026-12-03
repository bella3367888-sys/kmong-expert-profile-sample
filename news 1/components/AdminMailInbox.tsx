"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import InboxList, { targetsOf, type InboxTarget } from "@/components/InboxList";
import LengthPicker from "@/components/LengthPicker";
import { api, jsonInit } from "@/lib/client";
import type { InboxItem } from "@/lib/mail";
import type { Agency, Article, Length } from "@/lib/types";

/** 운영자 전용: 네이버 메일함(IMAP, 읽기 전용) */
export default function AdminMailInbox() {
  const router = useRouter();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [days, setDays] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [length, setLength] = useState<Length>("normal");
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ id: string; title: string }[]>([]);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    setError("");
    try {
      setItems(await api<InboxItem[]>(`/api/inbox?days=${d}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api<Agency[]>("/api/agencies").then(setAgencies).catch(() => {});
    load(3);
  }, [load]);

  const toggle = (key: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  async function createAll() {
    const targets: InboxTarget[] = (items ?? []).flatMap(targetsOf).filter((t) => selected.has(t.key));
    const ok: { id: string; title: string }[] = [];
    const fail: Record<string, string> = {};
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      setProgress(`${i + 1}/${targets.length} 작성 중… (한 건에 1~2분 걸릴 수 있어요)`);
      try {
        const a = await api<Article>("/api/articles", jsonInit("POST", { from: "mail", uid: t.uid, attachment: t.attachment, length, agencyId: t.agencyId }));
        ok.push({ id: a.id, title: a.title });
      } catch (e) {
        fail[t.key] = (e as Error).message;
      }
    }
    setProgress("");
    setFailures(fail);
    setSelected(new Set(Object.keys(fail)));
    if (ok.length && !Object.keys(fail).length) {
      router.push(`/articles/${ok[0].id}`);
      return;
    }
    setCreated(ok);
    load(days);
  }

  return (
    <div className="stack">
      <div className="row">
        <h2 style={{ margin: 0 }}>내 네이버 메일</h2>
        <span className="spacer" />
        <label className="row small">
          기간
          <select value={days} onChange={(e) => { const d = Number(e.target.value); setDays(d); load(d); }} style={{ width: "auto" }}>
            {[1, 2, 3, 5, 7, 14].map((d) => <option key={d} value={d}>최근 {d}일</option>)}
          </select>
        </label>
        <button onClick={() => load(days)} disabled={loading}>{loading ? "확인 중…" : "새 보도자료 확인"}</button>
      </div>

      {error && <div className="error">{error}</div>}
      {created.length > 0 && (
        <div className="card small">
          작성된 기사: {created.map((c) => <a key={c.id} href={`/articles/${c.id}`} style={{ marginRight: 10 }}>{c.title}</a>)}
        </div>
      )}
      {items && items.length === 0 && <p className="muted">이 기간에 보도자료로 보이는 메일이 없습니다.</p>}
      {items && items.length > 0 && <InboxList items={items} agencies={agencies} selected={selected} onToggle={toggle} failures={failures} />}

      <div className="row">
        <LengthPicker value={length} onChange={setLength} />
        <span className="spacer" />
        {progress && <span className="small muted">{progress}</span>}
        <button className="primary" disabled={!selected.size || Boolean(progress)} onClick={createAll}>
          선택한 보도자료로 기사 초안 만들기
        </button>
      </div>
      <p className="small muted">메일함은 읽기만 합니다. 메일을 지우거나 옮기지 않고, 읽음 표시도 바꾸지 않습니다.</p>
    </div>
  );
}
