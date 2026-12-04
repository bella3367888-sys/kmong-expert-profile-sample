"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/useMe";

const AUTH_PAGES = ["/login", "/signup", "/pending"];

export default function Nav() {
  const path = usePathname();
  const me = useMe();
  if (AUTH_PAGES.includes(path)) return null;
  const user = me?.user;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    location.href = "/login";
  }

  return (
    <nav className="nav" aria-label="주 메뉴">
      <Link href="/">보도자료</Link>
      <Link href="/digest">2시 모음</Link>
      <Link href="/upload">파일 올리기</Link>
      <Link href="/articles">저장된 기사</Link>
      <Link href="/style">내 문체</Link>
      <Link href="/ad/new">홍보기사</Link>
      <Link href="/critique">지적기사</Link>
      <Link href="/account">내 정보</Link>
      {user?.role === "admin" && (
        <>
          <Link href="/settings">설정</Link>
          <Link href="/agencies">출입처</Link>
          <Link href={me?.mode === "solo" ? "/admin/crawl" : "/admin"}>운영자</Link>
        </>
      )}
      {user && <button className="link-button" onClick={logout}>로그아웃</button>}
    </nav>
  );
}
