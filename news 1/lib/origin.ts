const LOCAL = ["localhost", "127.0.0.1", "[::1]"];

function allowedHosts(): Set<string> {
  const hosts = new Set(LOCAL);
  try {
    if (process.env.APP_URL) hosts.add(new URL(process.env.APP_URL).hostname.toLowerCase());
  } catch {
    // APP_URL 형식이 틀리면 로컬만 허용
  }
  return hosts;
}

function hostname(hostHeader: string): string {
  return hostHeader.replace(/:\d+$/, "").toLowerCase();
}

/** 서비스 도메인(APP_URL)이나 이 PC로 온 요청만, 그리고 다른 사이트에서 보낸 요청은 막는다. */
export function isAllowedRequest(req: Request): boolean {
  const hosts = allowedHosts();
  const host = req.headers.get("host") ?? new URL(req.url).host;
  if (!hosts.has(hostname(host))) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return hosts.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}

const PUBLIC_PREFIXES = ["/login", "/signup", "/api/auth/login", "/api/auth/signup", "/api/auth/logout", "/api/inbound", "/api/billing/webhook"];
const PUBLIC_FILES = /^\/(manifest\.webmanifest|favicon\.ico|icon-\d+\.png|robots\.txt)$/;

/** 세션 쿠키 없이 열 수 없는 경로인가. */
export function needsLogin(pathname: string): boolean {
  if (PUBLIC_FILES.test(pathname)) return false;
  return !PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
