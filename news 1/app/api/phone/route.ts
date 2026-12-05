import QRCode from "qrcode";
import { createPairToken, requireUser } from "@/lib/auth";
import { handle } from "@/lib/errors";
import { phoneUrls } from "@/lib/phone";

export const runtime = "nodejs";

/** 핸드폰에서 열 주소와 QR 코드. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = requireUser(req);
    const enabled = process.env.NW_ALLOW_LAN === "1";
    const urls = enabled ? phoneUrls() : [];
    return {
      enabled,
      urls: await Promise.all(urls.map(async (u) => {
        const link = `${u.url}/pair?t=${createPairToken(user.id)}`;
        return { ...u, qr: await QRCode.toString(link, { type: "svg", margin: 1, width: 180 }) };
      })),
    };
  });
}
