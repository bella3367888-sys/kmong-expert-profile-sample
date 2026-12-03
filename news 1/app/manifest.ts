import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "기사 작성 도우미",
    short_name: "기사도우미",
    description: "서남부권 출입기자를 위한 보도자료 기사 초안과 원문 대조",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5f2",
    theme_color: "#1f4e8c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
