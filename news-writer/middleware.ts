import { NextResponse, type NextRequest } from "next/server";
import { isAllowedRequest } from "@/lib/localOnly";

export function middleware(req: NextRequest) {
  if (!isAllowedRequest(req)) {
    return NextResponse.json({ error: "이 프로그램은 설치된 PC에서만 사용할 수 있습니다." }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
