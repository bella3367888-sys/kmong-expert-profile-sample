import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 서버 전용 네이티브·대형 라이브러리는 번들하지 않고 그대로 불러온다.
  serverExternalPackages: ["kordoc", "pdf-parse", "imapflow", "mailparser", "mammoth", "better-sqlite3"],
};

export default nextConfig;
