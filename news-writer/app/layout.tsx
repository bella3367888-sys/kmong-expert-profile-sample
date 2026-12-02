import type { Metadata } from "next";
import Link from "next/link";
import SetupBanner from "@/components/SetupBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "기사 작성 도우미",
  description: "보도자료를 기사 초안으로, 문장마다 원문 대조",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <Link href="/" className="brand">기사 작성 도우미</Link>
            <nav className="nav">
              <Link href="/">보도자료함</Link>
              <Link href="/upload">파일 올리기</Link>
              <Link href="/articles">저장된 기사</Link>
              <Link href="/agencies">출입처</Link>
              <Link href="/settings">설정</Link>
            </nav>
          </div>
        </header>
        <main>
          <SetupBanner />
          {children}
        </main>
      </body>
    </html>
  );
}
