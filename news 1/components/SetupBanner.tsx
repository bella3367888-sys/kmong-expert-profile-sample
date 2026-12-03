"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { PublicSettings } from "@/lib/settings";
import { loadMe } from "@/lib/useMe";

/** 운영자에게만: Claude API 키가 없으면 안내한다. */
export default function SetupBanner() {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    loadMe().then((me) => {
      if (me?.user.role !== "admin") return;
      api<PublicSettings>("/api/settings")
        .then((s) => setMissing(!s.configured.anthropic))
        .catch(() => {});
    });
  }, []);
  if (!missing) return null;
  return (
    <div className="banner">
      설정에서 Claude API 키를 먼저 입력하세요. <Link href="/settings">설정으로 가기</Link>
    </div>
  );
}
