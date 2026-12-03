import { describe, it, expect } from "vitest";
import pkg from "../package.json";
import { isAllowedRequest } from "@/lib/localOnly";

describe("내 PC에서만 접속", () => {
  it("서버는 127.0.0.1에만 열린다", () => {
    expect(pkg.scripts.start).toContain("-H 127.0.0.1");
    expect(pkg.scripts.dev).toContain("-H 127.0.0.1");
  });

  const req = (host: string, origin?: string) =>
    new Request(`http://${host}/api/articles`, { method: "POST", headers: { host, ...(origin ? { origin } : {}) } });

  it("localhost 화면에서 온 요청은 허용", () => {
    expect(isAllowedRequest(req("localhost:3000", "http://localhost:3000"))).toBe(true);
    expect(isAllowedRequest(req("127.0.0.1:3000", "http://127.0.0.1:3000"))).toBe(true);
    expect(isAllowedRequest(req("localhost:3000"))).toBe(true);
  });

  it("다른 사이트에서 보낸 요청은 거부", () => {
    expect(isAllowedRequest(req("localhost:3000", "https://evil.example"))).toBe(false);
  });

  it("다른 기기가 IP로 접속하면 거부", () => {
    expect(isAllowedRequest(req("192.168.0.10:3000", "http://192.168.0.10:3000"))).toBe(false);
  });
});
