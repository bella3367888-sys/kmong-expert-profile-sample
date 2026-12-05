"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/useMe";

const AUTH_PAGES = ["/login", "/signup", "/pending"];

/** 주 메뉴는 두 가지 일(보도자료 → 내 기사, 지적기사)만. 나머지는 [더보기]에. */
export default function Nav() {
  const path = usePathname();
  const me = useMe();
  if (AUTH_PAGES.includes(path)) return null;
  const user = me?.user;
  const admin = user?.role === "admin";

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    location.href = "/login";
  }

  return (
    <nav className="nav" aria-label="주 메뉴">
      <Link href="/">보도자료</Link>
      <Link href="/digest">2시 모음</Link>
      <Link href="/critique">지적기사</Link>
      <Link href="/style">내 문체</Link>
      <Link href="/articles">저장된 기사</Link>
      <details className="more">
        <summary>더보기</summary>
        <div className="more-menu">
          <Link href="/phone">📱 핸드폰에서 쓰기</Link>
          <Link href="/upload">파일 올리기</Link>
          <Link href="/ad/new">홍보기사</Link>
          <Link href="/account">내 정보</Link>
          {admin && (
            <>
              <Link href="/settings">설정 (Claude 키)</Link>
              <Link href={me?.mode === "solo" ? "/admin/crawl" : "/admin"}>운영자</Link>
              <Link href="/agencies">출입처</Link>
            </>
          )}
          {user && me?.mode !== "solo" && <button className="link-button" onClick={logout}>로그아웃</button>}
        </div>
      </details>
    </nav>
  );
}
