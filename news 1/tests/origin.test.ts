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

describe("핸드폰 연결 (같은 와이파이·Tailscale)", async () => {
  const { phoneUrls, isPrivateHost } = await import("@/lib/phone");
  afterEach(() => delete process.env.NW_ALLOW_LAN);

  it("NW_ALLOW_LAN이 없으면 사설 IP 접속도 막는다", () => {
    expect(isAllowedRequest(req("192.168.0.10:3000", "http://192.168.0.10:3000"))).toBe(false);
  });

  it("NW_ALLOW_LAN=1이면 집 와이파이·Tailscale 주소는 허용, 공인 IP·다른 사이트는 거부", () => {
    process.env.NW_ALLOW_LAN = "1";
    expect(isAllowedRequest(req("192.168.0.10:3000", "http://192.168.0.10:3000"))).toBe(true);
    expect(isAllowedRequest(req("100.101.102.103:3000"))).toBe(true);
    expect(isAllowedRequest(req("8.8.8.8:3000"))).toBe(false);
    expect(isAllowedRequest(req("192.168.0.10:3000", "https://evil.example"))).toBe(false);
  });

  it("사설 주소 판별", () => {
    for (const h of ["10.0.0.5", "172.16.3.4", "172.31.0.1", "192.168.1.20", "100.64.0.1", "100.127.255.1"]) expect(isPrivateHost(h)).toBe(true);
    for (const h of ["172.32.0.1", "8.8.8.8", "100.128.0.1", "example.com"]) expect(isPrivateHost(h)).toBe(false);
  });

  it("PC의 사설 IP로 핸드폰 주소를 만든다 (Tailscale 주소는 따로 표시)", () => {
    const ifaces = {
      "Wi-Fi": [{ address: "192.168.0.23", family: "IPv4", internal: false }, { address: "fe80::1", family: "IPv6", internal: false }],
      Tailscale: [{ address: "100.88.1.2", family: "IPv4", internal: false }],
      lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
    } as unknown as NodeJS.Dict<import("node:os").NetworkInterfaceInfo[]>;
    expect(phoneUrls(ifaces, 3000)).toEqual([
      { kind: "wifi", url: "http://192.168.0.23:3000" },
      { kind: "tailscale", url: "http://100.88.1.2:3000" },
    ]);
  });
});
