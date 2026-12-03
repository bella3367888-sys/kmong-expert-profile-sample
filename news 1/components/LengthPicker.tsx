"use client";
import type { Length } from "@/lib/types";

const OPTIONS: [Length, string][] = [["short", "단신 (3~5문장)"], ["normal", "일반 (8~12문장)"], ["long", "상세 (15문장 이상)"]];

export default function LengthPicker({ value, onChange }: { value: Length; onChange: (v: Length) => void }) {
  return (
    <label className="row small">
      분량
      <select value={value} onChange={(e) => onChange(e.target.value as Length)} style={{ width: "auto" }}>
        {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
