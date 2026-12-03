import { describe, it, expect, afterEach } from "vitest";
import pkg from "../package.json";
import { isAllowedRequest, needsLogin } from "@/lib/origin";

const req = (host: string, origin?: string, method = "POST") =>
  new Request(`http://${host}/api/articles`, { method, headers: { host, ...(origin ? { origin } : {}) } });

describe("접속 허용 범위", () => {
  afterEach(() => delete process.env.APP_URL);

  it("앱 서버는 127.0.0.1에만 열린다 (외부는 Caddy가 받아 넘긴다)", () => {
    expect(pkg.scripts.start).toContain("-H 127.0.0.1");
    expect(pkg.scripts.dev).toContain("-H 127.0.0.1");
  });

  it("localhost 화면에서 온 요청은 허용", () => {
    expect(isAllowedRequest(req("localhost:3000", "http://localhost:3000"))).toBe(true);
    expect(isAllowedRequest(req("127.0.0.1:3000"))).toBe(true);
  });

  it("서비스 도메인(APP_URL)으로 온 요청은 허용", () => {
    process.env.APP_URL = "https://news.example.kr";
    expect(isAllowedRequest(req("news.example.kr", "https://news.example.kr"))).toBe(true);
  });

  it("다른 사이트에서 보낸 쓰기 요청은 거부", () => {
    process.env.APP_URL = "https://news.example.kr";
    expect(isAllowedRequest(req("news.example.kr", "https://evil.example"))).toBe(false);
    expect(isAllowedRequest(req("localhost:3000", "https://evil.example"))).toBe(false);
  });

  it("등록되지 않은 호스트 이름은 거부", () => {
    expect(isAllowedRequest(req("192.168.0.10:3000", "http://192.168.0.10:3000"))).toBe(false);
  });

  it("로그인 없이 열리는 경로", () => {
    for (const p of ["/login", "/signup", "/api/auth/login", "/api/auth/signup", "/api/inbound", "/manifest.webmanifest", "/icon-192.png"]) {
      expect(needsLogin(p)).toBe(false);
    }
    for (const p of ["/", "/articles/x", "/api/articles", "/admin", "/api/auth/me"]) expect(needsLogin(p)).toBe(true);
  });
});
