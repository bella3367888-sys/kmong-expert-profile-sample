import os from "node:os";
import { isPrivateHost } from "./origin";

export { isPrivateHost };

export type PhoneUrl = { kind: "wifi" | "tailscale"; url: string };

/** 이 PC의 사설 IP로 핸드폰에서 열 주소를 만든다. */
export function phoneUrls(ifaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces(), port = Number(process.env.PORT) || 3000): PhoneUrl[] {
  const out: PhoneUrl[] = [];
  for (const list of Object.values(ifaces)) {
    for (const i of list ?? []) {
      if (i.internal || i.family !== "IPv4" || !isPrivateHost(i.address)) continue;
      const [a, b] = i.address.split(".").map(Number);
      out.push({ kind: a === 100 && b >= 64 && b <= 127 ? "tailscale" : "wifi", url: `http://${i.address}:${port}` });
    }
  }
  return out.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "wifi" ? -1 : 1));
}
