import Link from "next/link";

export default function AdminTabs({ current }: { current: "users" | "config" | "crawl" | "backup" }) {
  const tabs = [
    ["users", "/admin", "회원"],
    ["config", "/admin/config", "요금제"],
    ["crawl", "/admin/crawl", "보도자료 수집"],
    ["backup", "/admin/backup", "백업"],
  ] as const;
  return (
    <div className="row admin-tabs">
      {tabs.map(([k, href, label]) => (
        <Link key={k} href={href} className={`button${k === current ? " primary" : ""}`} aria-current={k === current ? "page" : undefined}>{label}</Link>
      ))}
    </div>
  );
}
