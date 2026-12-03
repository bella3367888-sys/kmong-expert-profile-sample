"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { PublicSettings } from "@/lib/settings";

export default function SetupBanner() {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    api<PublicSettings>("/api/settings")
      .then((s) => setMissing(!s.configured.mail || !s.configured.anthropic))
      .catch(() => {});
  }, []);
  if (!missing) return null;
  return (
    <div className="banner">
      설정에서 메일 계정과 Claude API 키를 먼저 입력하세요. <Link href="/settings">설정으로 가기</Link>
    </div>
  );
}
