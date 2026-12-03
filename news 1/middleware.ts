import { NextResponse, type NextRequest } from "next/server";
import { isAllowedRequest, needsLogin } from "@/lib/origin";

export function middleware(req: NextRequest) {
  if (!isAllowedRequest(req)) {
    return NextResponse.json({ error: "허용되지 않은 접속이에요." }, { status: 403 });
  }
  const { pathname } = req.nextUrl;
  if (needsLogin(pathname) && !req.cookies.get("nw_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
