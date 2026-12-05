import Link from "next/link";
import type { UsageSummary } from "@/lib/quotaTypes";

export default function UsageBadge({ usage }: { usage: UsageSummary }) {
  if (usage.plan === "paid") {
    return <span className="small muted">이번 달 남은 기사 {usage.pressLeft}건</span>;
  }
  return (
    <span className="small muted">
      무료 · 오늘 남은 기사 <b>{usage.pressLeft}</b>건 · <Link href="/plans">유료 안내</Link>
    </span>
  );
}
