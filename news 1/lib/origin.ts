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

/** 집 와이파이(사설 IP)·Tailscale(100.64.0.0/10) 주소인가. */
export function isPrivateHost(h: string): boolean {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function hostOk(h: string, hosts: Set<string>): boolean {
  return hosts.has(h) || (process.env.NW_ALLOW_LAN === "1" && isPrivateHost(h));
}

/** 서비스 도메인(APP_URL)이나 이 PC(핸드폰 연결 모드면 같은 와이파이·Tailscale)로 온 요청만, 다른 사이트에서 보낸 요청은 막는다. */
export function isAllowedRequest(req: Request): boolean {
  const hosts = allowedHosts();
  const host = req.headers.get("host") ?? new URL(req.url).host;
  if (!hostOk(hostname(host), hosts)) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const o = new URL(origin).hostname.toLowerCase();
    return o === hostname(host) || hosts.has(o);
  } catch {
    return false;
  }
}

/** 이 PC(localhost)에서 온 요청인가. */
export function isLocalHost(req: Request): boolean {
  const host = req.headers.get("host") ?? new URL(req.url).host;
  return LOCAL.includes(hostname(host));
}

const PUBLIC_PREFIXES = ["/pair", "/login", "/signup", "/api/auth/login", "/api/auth/signup", "/api/auth/logout", "/api/inbound", "/api/billing/webhook"];
const PUBLIC_FILES = /^\/(manifest\.webmanifest|favicon\.ico|icon-\d+\.png|robots\.txt)$/;

/** 세션 쿠키 없이 열 수 없는 경로인가. */
export function needsLogin(pathname: string): boolean {
  if (PUBLIC_FILES.test(pathname)) return false;
  return !PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
