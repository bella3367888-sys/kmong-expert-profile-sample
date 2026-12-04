"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import LengthPicker from "@/components/LengthPicker";
import { api, fmtTime, jsonInit } from "@/lib/client";
import type { DigestGroup } from "@/lib/press/digest";
import { REGIONS } from "@/lib/regions";
import type { Article, Length } from "@/lib/types";
import { useMe } from "@/lib/useMe";

type Digest = { window: { from: string; to: string }; groups: DigestGroup[]; total: number };

function label(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 오후 2시`;
}

export default function DigestPage() {
  const me = useMe();
  const router = useRouter();
  const [regions, setRegions] = useState<string[] | null>(null);
  const [data, setData] = useState<Digest | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [length, setLength] = useState<Length>("normal");
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<Record<string, string>>({});

  useEffect(() => {
    if (me && regions === null) setRegions(me.user.regions);
  }, [me, regions]);

  const load = useCallback(async () => {
    if (regions === null) return;
    setError("");
    try {
      setData(await api<Digest>(`/api/press/digest?regions=${encodeURIComponent(regions.join(","))}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [regions]);
  useEffect(() => {
    load();
  }, [load]);

  const toggleRegion = (r: string) => setRegions((cur) => (cur ?? []).includes(r) ? (cur ?? []).filter((x) => x !== r) : [...(cur ?? []), r]);
  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  async function createAll() {
    const ids = [...selected];
    const ok: string[] = [];
    const fail: Record<string, string> = {};
    for (let i = 0; i < ids.length; i++) {
      setProgress(`${i + 1}/${ids.length} 작성 중… (한 건에 1~2분 걸릴 수 있어요)`);
      try {
        const a = await api<Article>("/api/articles", jsonInit("POST", { from: "press", pressId: ids[i], length }));
        ok.push(a.id);
      } catch (e) {
        fail[ids[i]] = (e as Error).message;
      }
    }
    setProgress("");
    setFailures(fail);
    setSelected(new Set(Object.keys(fail)));
    if (ok.length && !Object.keys(fail).length) router.push(`/articles/${ok[0]}`);
    else load();
  }

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ margin: 0 }}>{data ? `${label(data.window.to)} 보도자료 모음` : "오후 2시 보도자료 모음"}</h1>
        <span className="spacer" />
        {data && <span className="small muted">{fmtTime(data.window.from)} ~ {fmtTime(data.window.to)} · {data.total}건</span>}
      </div>
      <p className="muted small">매일 오후 2시에 새 보도자료를 한 번 더 모아서, 전날 2시부터 그날 2시까지 들어온 보도자료를 기관별로 묶어 보여 줘요.</p>

      <div className="card row" aria-label="지역">
        {REGIONS.map((r) => (
          <button key={r} type="button" className={`chip-button${regions?.includes(r) ? " on" : ""}`} aria-pressed={Boolean(regions?.includes(r))} onClick={() => toggleRegion(r)}>{r}</button>
        ))}
        {regions && regions.length > 0 && <button type="button" className="link-button small" onClick={() => setRegions([])}>전체 보기</button>}
      </div>

      {error && <div className="error">{error}</div>}
      {data && data.total === 0 && <div className="card muted">이 구간에 들어온 보도자료가 없어요. 지역을 바꾸거나 <Link href="/">보도자료</Link> 화면에서 기간을 늘려 보세요.</div>}
      {data?.groups.map((g) => (
        <section key={g.name} className="card">
          <h2 className="row" style={{ margin: 0 }}>{g.name} <span className="chip">{g.items.length}건</span>{g.region && <span className="chip">{g.region}</span>}</h2>
          {g.items.map((it) => (
            <div key={it.id} className="inbox-item">
              <div className="inbox-file">
                <input type="checkbox" id={`d-${it.id}`} checked={selected.has(it.id)} onChange={() => toggle(it.id)} aria-label={it.title} />
                <label htmlFor={`d-${it.id}`} className="inbox-subject">{it.title}</label>
                {it.origin === "mail" && <span className="chip mine">내 메일</span>}
                {it.doneArticleId && <Link href={`/articles/${it.doneArticleId}`} className="chip done">작성됨</Link>}
                <span className="spacer" />
                <span className="small muted">{fmtTime(it.postedAt)}</span>
              </div>
              <div className="small muted press-snippet">{it.snippet}</div>
              {failures[it.id] && <div className="error small">{failures[it.id]}</div>}
            </div>
          ))}
        </section>
      ))}

      {data && data.total > 0 && (
        <div className="row sticky-actions">
          <LengthPicker value={length} onChange={setLength} />
          <span className="spacer" />
          {progress && <span className="small muted">{progress}</span>}
          <button className="primary" disabled={!selected.size || Boolean(progress)} onClick={createAll}>선택한 보도자료로 기사 초안 만들기</button>
        </div>
      )}
    </div>
  );
}
