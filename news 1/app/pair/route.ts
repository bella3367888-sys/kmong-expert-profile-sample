import { consumePairToken, createSession, PAIR_DAYS, sessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

/** 핸드폰이 PC 화면의 QR(연결 코드)을 열면 1년짜리 로그인을 심고 첫 화면으로 보낸다. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const userId = consumePairToken(url.searchParams.get("t") ?? "");
  const host = req.headers.get("host") ?? url.host;
  const proto = url.protocol;
  if (!userId) return Response.redirect(`${proto}//${host}/login?pair=expired`, 307);
  const res = new Response(null, { status: 307, headers: { location: `${proto}//${host}/` } });
  res.headers.append("set-cookie", sessionCookie(createSession(userId, PAIR_DAYS), PAIR_DAYS));
  return res;
}
