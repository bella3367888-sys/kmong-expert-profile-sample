"use client";
import Link from "next/link";
import { useState } from "react";
import { sentenceText } from "@/lib/formatText";
import type { Draft } from "@/lib/types";

function DraftText({ d }: { d: Draft }) {
  return (
    <div className="stack compare-text">
      <div className="headline-text">{d.headline}</div>
      {d.subhead && <div className="muted">{d.subhead}</div>}
      <p className="lead">{sentenceText(d.lead, false)}</p>
      <p>{d.body.map((s) => sentenceText(s, false)).join(" ")}</p>
    </div>
  );
}

/** 무료 초안과 내 문체 버전을 나란히 (핸드폰에서는 탭). */
export default function CompareView({ base, styled, free, onAdopt }: { base: Draft; styled: Draft; free: boolean; onAdopt: () => void }) {
  const [tab, setTab] = useState<"base" | "styled">("styled");
  const flagged = [styled.lead, ...styled.body].filter((s) => s.status === "unsupported").length;
  return (
    <section className="card stack" aria-label="문체 비교">
      <h2>무료 초안 vs 내 문체 버전</h2>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "base"} onClick={() => setTab("base")}>{free ? "무료 초안" : "지금 초안"}</button>
        <button role="tab" aria-selected={tab === "styled"} onClick={() => setTab("styled")}>내 문체</button>
      </div>
      <div className="compare" data-tab={tab}>
        <div className="compare-col" data-col="base">
          <div className="small muted">{free ? "무료 초안 (일반 기사체)" : "지금 초안"}</div>
          <DraftText d={base} />
        </div>
        <div className="compare-col" data-col="styled">
          <div className="small muted">내 문체 버전{flagged > 0 && <span className="bad-text"> · ⚠ {flagged}문장 확인 필요</span>}</div>
          <DraftText d={styled} />
        </div>
      </div>
      <div className="row">
        <button onClick={onAdopt}>내 문체 버전으로 바꾸기</button>
        <span className="spacer" />
        {free && <Link href="/plans" className="button primary">유료로 계속 쓰기</Link>}
      </div>
      {free && <p className="muted small">유료로 바꾸면 모든 보도자료 초안이 처음부터 내 문체로 나와요. 홍보기사·지적기사도 쓸 수 있어요.</p>}
    </section>
  );
}
