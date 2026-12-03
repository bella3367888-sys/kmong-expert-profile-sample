const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostname(hostHeader: string): string {
  return hostHeader.replace(/:\d+$/, "").toLowerCase();
}

/** 이 PC 브라우저에서 온 요청만 허용한다 (다른 기기·다른 사이트 차단). */
export function isAllowedRequest(req: Request): boolean {
  const host = req.headers.get("host") ?? new URL(req.url).host;
  if (!LOCAL.has(hostname(host))) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return LOCAL.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}
