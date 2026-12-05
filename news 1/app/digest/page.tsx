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

type Digest = { window: { from: string; to: string; ready: boolean }; groups: DigestGroup[]; total: number };

/** 한국 시간 기준 n일 전 날짜 (YYYY-MM-DD) */
function kstDate(daysAgo: number): string {
  return new Date(Date.now() + 9 * 3600_000 - daysAgo * 86400_000).toISOString().slice(0, 10);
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
  const [date, setDate] = useState<string>(kstDate(0));
  const [collecting, setCollecting] = useState("");

  useEffect(() => {
    if (me && regions === null) setRegions(me.user.regions);
  }, [me, regions]);

  const load = useCallback(async () => {
    if (regions === null) return;
    setError("");
    try {
      setData(await api<Digest>(`/api/press/digest?date=${date}&regions=${encodeURIComponent(regions.join(","))}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [regions, date]);

  async function collectNow() {
    setCollecting("기관 홈페이지에서 보도자료를 모으고 있어요… (기관 수에 따라 1~5분)");
    setError("");
    try {
      const r = await api<{ results: Record<string, { ok: boolean; added?: number; error?: string }> }>("/api/admin/crawl", jsonInit("POST", { run: true, wait: true }));
      const vals = Object.values(r.results);
      const added = vals.reduce((n, v) => n + (v.added ?? 0), 0);
      const failed = vals.filter((v) => !v.ok).length;
      setCollecting(`새 보도자료 ${added}건을 모았어요.${failed ? ` 실패한 기관 ${failed}곳은 운영자 → 보도자료 수집에서 확인해 주세요.` : ""}`);
      await load();
    } catch (e) {
      setCollecting("");
      setError((e as Error).message);
    }
  }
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

  async function makeOne(id: string) {
    setProgress("기사로 바꾸는 중… (1~2분)");
    try {
      const a = await api<Article>("/api/articles", jsonInit("POST", { from: "press", pressId: id, length }));
      router.push(`/articles/${a.id}`);
    } catch (e) {
      setFailures({ [id]: (e as Error).message });
      setProgress("");
    }
  }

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
        <h1 style={{ margin: 0 }}>{`${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 오후 2시 보도자료 모음`}</h1>
        <span className="spacer" />
        {data && <span className="small muted">{fmtTime(data.window.from)} ~ {fmtTime(data.window.to)} · {data.total}건{!data.window.ready && " (2시 전 — 지금까지 모인 것)"}</span>}
      </div>
      <div className="row">
        {[0, 1, 2].map((d) => (
          <button key={d} className={date === kstDate(d) ? "primary" : ""} onClick={() => setDate(kstDate(d))}>{d === 0 ? "오늘" : d === 1 ? "어제" : "그저께"}</button>
        ))}
        <input type="date" value={date} max={kstDate(0)} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: "auto" }} aria-label="날짜" />
        <span className="spacer" />
        {me?.user.role === "admin" && <button onClick={collectNow} disabled={Boolean(collecting) && collecting.endsWith("분)")}>지금 모으기</button>}
      </div>
      {collecting && <p className="small muted">{collecting}</p>}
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
                <button className="primary small-btn" disabled={Boolean(progress)} onClick={() => makeOne(it.id)}>내 기사로</button>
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
