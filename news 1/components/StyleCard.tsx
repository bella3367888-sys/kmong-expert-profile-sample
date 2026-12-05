"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { StyleProfile } from "@/lib/style";

/** 두 프로그램 옆에 늘 보이는 "내 문체" 상태. */
export default function StyleCard() {
  const [p, setP] = useState<StyleProfile | null>(null);
  useEffect(() => {
    fetch("/api/style").then((r) => (r.ok ? r.json() : null)).then(setP).catch(() => {});
  }, []);
  const n = p?.samples.length ?? 0;
  return (
    <Link href="/style" className="card style-card">
      <b>✍️ 내 문체</b>
      {n === 0 ? (
        <span className="small">아직 비어 있어요. 예전 기사를 넣으면 초안이 내가 쓴 것처럼 나와요 →</span>
      ) : (
        <span className="small">기사 {n}편 학습{p?.summary ? " · 분석 완료" : " · 분석 전"} — 모든 초안에 적용돼요 · 고치기 →</span>
      )}
    </Link>
  );
}
