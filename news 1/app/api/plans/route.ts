import { requireUser } from "@/lib/auth";
import { billingEnabled } from "@/lib/billing";
import { getConfig } from "@/lib/config";
import { handle } from "@/lib/errors";

export const runtime = "nodejs";

/** 요금 안내 화면용 공개 값 (승인 대기 회원도 볼 수 있다). */
export async function GET(req: Request) {
  return handle(async () => {
    requireUser(req, { allowPending: true });
    const c = getConfig();
    return {
      free_daily_press: c.free_daily_press, style_trials: c.style_trials, paid_monthly_press: c.paid_monthly_press,
      paid_monthly_ad: c.paid_monthly_ad, paid_monthly_critique: c.paid_monthly_critique, price_text: c.price_text,
      contact_text: c.contact_text, price_krw: c.price_krw, canPay: billingEnabled() && c.price_krw > 0,
    };
  });
}
