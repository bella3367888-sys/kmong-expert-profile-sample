"use client";
import { useEffect, useState } from "react";
import type { PublicUser } from "./publicUser";

export type Me = { user: PublicUser; usage?: import("./quotaTypes").UsageSummary; mode?: "solo" | "service" };

let cache: Promise<Me | null> | null = null;

/** 로그인한 사용자 정보. 한 화면 안에서는 한 번만 불러온다. */
export function loadMe(): Promise<Me | null> {
  if (!cache) {
    cache = fetch("/api/auth/me")
      .then((r) => (r.ok ? (r.json() as Promise<Me>) : null))
      .catch(() => null);
  }
  return cache;
}

export function refreshMe(): Promise<Me | null> {
  cache = null;
  return loadMe();
}

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    loadMe().then(setMe);
  }, []);
  return me;
}
