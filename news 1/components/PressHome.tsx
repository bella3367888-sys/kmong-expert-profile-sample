"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import LengthPicker from "@/components/LengthPicker";
import StyleCard from "@/components/StyleCard";
import UsageBadge from "@/components/UsageBadge";
import { api, fmtTime, jsonInit } from "@/lib/client";
import type { OtherMail, PressListItem } from "@/lib/press/pressStore";
import type { UsageSummary } from "@/lib/quotaTypes";
import { REGIONS } from "@/lib/regions";
import type { Article, Length } from "@/lib/types";
import type { Me } from "@/lib/useMe";

type PressResponse = { items: PressListItem[]; other: OtherMail[]; usage: UsageSummary };

export default function PressHome({ me }: { me: Me }) {
  const router = useRouter();
  const [regions, setRegions] = useState<string[]>(me.user.regions);
  const [days, setDays] = useState(3);
  const [q, setQ] = useState("");
  const [data, setData] = useState<PressResponse | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [length, setLength] = useState<Length>("normal");
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ id: string; title: string }[]>([]);

  const load = useCallback(async () => {
    setError("");
    const params = new URLSearchParams({ days: String(days), regions: regions.join(","), q });
    try {
      setData(await api<PressResponse>(`/api/press?${params}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [days, regions, q]);
  useEffect(() => {
    load();
  }, [load]);

  const toggleRegion = (r: string) => setRegions((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function makeOne(id: string) {
    setProgress("기사로 바꾸는 중… (1~2분)");
    setFailures({});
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
    const ok: { id: string; title: string }[] = [];
    const fail: Record<string, string> = {};
    for (let i = 0; i < ids.length; i++) {
      setProgress(`${i + 1}/${ids.length} 작성 중… (한 건에 1~2분 걸릴 수 있어요)`);
      try {
        const a = await api<Article>("/api/articles", jsonInit("POST", { from: "press", pressId: ids[i], length }));
        ok.push({ id: a.id, title: a.title });
      } catch (e) {
        fail[ids[i]] = (e as Error).message;
        if ((e as Error).message.includes("모두 썼어요") || (e as Error).message.includes("모두 찼어요")) break;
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
    load();
  }

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ margin: 0 }}>보도자료</h1>
        <span className="spacer" />
        {data && me.mode !== "solo" && <UsageBadge usage={data.usage} />}
      </div>

      <StyleCard />
      <Link href="/digest" className="card digest-link">📋 오후 2시 보도자료 모음 보기 <span className="muted small">— 전날 2시부터 그날 2시까지 기관별로 묶어 봐요</span></Link>

      <div className="card stack">
        <div className="row" aria-label="지역">
          {REGIONS.map((r) => (
            <button key={r} type="button" className={`chip-button${regions.includes(r) ? " on" : ""}`} aria-pressed={regions.includes(r)} onClick={() => toggleRegion(r)}>{r}</button>
          ))}
          {regions.length > 0 && <button type="button" className="link-button small" onClick={() => setRegions([])}>전체 보기</button>}
        </div>
        <div className="row">
          <input type="text" placeholder="제목·내용 검색" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} aria-label="검색" />
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: "auto" }} aria-label="기간">
            {[1, 2, 3, 5, 7, 14, 30].map((d) => <option key={d} value={d}>최근 {d}일</option>)}
          </select>
          <button onClick={load}>새로고침</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {created.length > 0 && (
        <div className="card small">작성된 기사: {created.map((c) => <Link key={c.id} href={`/articles/${c.id}`} style={{ marginRight: 10 }}>{c.title}</Link>)}</div>
      )}
      {data && data.items.length === 0 && (
        <div className="card muted">
          이 조건에 맞는 보도자료가 없어요. 기간을 늘리거나 지역을 바꿔 보세요.
          {!me.user.inboxAddress ? null : <> 메일로 받는 보도자료는 <Link href="/account">내 정보</Link>의 전용 주소로 자동 전달해 두면 여기에 모여요.</>}
        </div>
      )}
      {data && data.items.length > 0 && (
        <div className="card">
          {data.items.map((it) => (
            <div className="inbox-item" key={it.id}>
              <div className="row small muted">
                <span className={`chip${it.origin === "mail" ? " mine" : ""}`}>{it.origin === "web" ? "홈페이지" : "내 메일"}</span>
                {it.region && <span className="chip">{it.region}</span>}
                <span>{it.from}</span>
                <span className="spacer" />
                <span>{fmtTime(it.postedAt ?? it.fetchedAt)}</span>
              </div>
              <div className="inbox-file">
                <input type="checkbox" id={`p-${it.id}`} checked={selected.has(it.id)} onChange={() => toggle(it.id)} aria-label={it.title} />
                <label htmlFor={`p-${it.id}`} className="inbox-subject">{it.title}</label>
                {it.doneArticleId && <Link href={`/articles/${it.doneArticleId}`} className="chip done">작성됨</Link>}
                <span className="spacer" />
                <button className="primary small-btn" disabled={Boolean(progress)} onClick={() => makeOne(it.id)}>내 기사로</button>
              </div>
              <div className="small muted press-snippet">{it.snippet}</div>
              <div className="row small">
                {it.files.map((f) => (
                  <a key={f.index} href={`/api/press/${it.id}/files/${f.index}`} className="chip">{f.kind === "photo" ? "사진" : "📎"} {f.name}</a>
                ))}
                {it.url && <a href={it.url} target="_blank" rel="noreferrer" className="small">원문 게시글 ↗</a>}
              </div>
              {failures[it.id] && <div className="error small">{failures[it.id]}</div>}
            </div>
          ))}
        </div>
      )}

      <div className="row sticky-actions">
        <LengthPicker value={length} onChange={setLength} />
        <span className="spacer" />
        {progress && <span className="small muted">{progress}</span>}
        <button className="primary" disabled={!selected.size || Boolean(progress)} onClick={createAll}>선택한 보도자료로 기사 초안 만들기</button>
      </div>

      {data && data.other.length > 0 && (
        <details className="card">
          <summary>기타 메일 {data.other.length}통 <span className="muted small">(보도자료가 아닌 전달 메일 · 7일 뒤 자동 삭제)</span></summary>
          {data.other.map((m) => (
            <div key={m.id} className="inbox-item">
              <div className="row small muted"><span>{m.from}</span><span className="spacer" /><span>{fmtTime(m.receivedAt)}</span></div>
              <div className="inbox-subject">{m.subject}</div>
              <div className="small press-snippet">{linkify(m.bodyText.slice(0, 600))}</div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

/** 네이버 전달 확인 메일의 링크를 누를 수 있게 한다. */
function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : <span key={i}>{part}</span>,
  );
}
