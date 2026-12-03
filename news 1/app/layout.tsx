import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Nav from "@/components/Nav";
import SetupBanner from "@/components/SetupBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "기사 작성 도우미",
  description: "서남부권 출입기자를 위한 보도자료 기사 초안과 원문 대조",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4e8c" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <Link href="/" className="brand">기사 작성 도우미</Link>
            <Nav />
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
