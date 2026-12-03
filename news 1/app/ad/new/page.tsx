"use client";
import PaidGate from "@/components/PaidGate";

export default function AdNewPage() {
  return (
    <PaidGate feature="ad">
      <p className="muted">홍보기사 기능을 준비하고 있어요.</p>
    </PaidGate>
  );
}
