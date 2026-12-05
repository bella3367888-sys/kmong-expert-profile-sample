"use client";
import { useState } from "react";
import AdminMailInbox from "@/components/AdminMailInbox";
import PressHome from "@/components/PressHome";
import { useMe } from "@/lib/useMe";

export default function Home() {
  const me = useMe();
  const [tab, setTab] = useState<"press" | "imap">("press");
  if (!me) return <p className="muted">불러오는 중…</p>;
  if (me.user.role !== "admin") return <PressHome me={me} />;
  return (
    <div className="stack">
      <div className="row" role="tablist" aria-label="보도자료 보기">
        <button role="tab" aria-selected={tab === "press"} className={tab === "press" ? "primary" : ""} onClick={() => setTab("press")}>보도자료</button>
        <button role="tab" aria-selected={tab === "imap"} className={tab === "imap" ? "primary" : ""} onClick={() => setTab("imap")}>내 네이버 메일</button>
      </div>
      {tab === "press" ? <PressHome me={me} /> : <AdminMailInbox />}
    </div>
  );
}
