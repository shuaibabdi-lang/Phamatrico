"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ItemPicker } from "@/components/pickers";

export function MovementFilter({ item, from, to, tab }: { item: { id: string; label: string } | null; from: string; to: string; tab: string }) {
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  const [f, setF] = useState(from), [t, setT] = useState(to);
  const [pending, start] = useTransition();
  const go = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };
  const tabs = [["ledger", "Movements"], ["suppliers", "Last Suppliers"], ["customers", "Last Customers"]];
  return (
    <div className="no-print mb-4 space-y-3">
      <div className="card card-pad flex flex-wrap items-end gap-3">
        <div className="min-w-72 flex-1"><label className="label">Item</label>
          {item ? <div className="flex gap-2"><div className="input truncate">{item.label}</div><button className="btn" onClick={() => go({ item: "" })} aria-label="Clear item">✕</button></div>
            : <ItemPicker onPick={(h) => go({ item: h.id })} />}
        </div>
        <label className="text-xs text-muted">Date From<input type="date" className="input mt-1 w-40" value={f} onChange={(e) => setF(e.target.value)} /></label>
        <label className="text-xs text-muted">Date To<input type="date" className="input mt-1 w-40" value={t} onChange={(e) => setT(e.target.value)} /></label>
        <button className="btn btn-primary" onClick={() => go({ from: f, to: t })}>Select</button>
        {pending && <span className="pb-2 text-xs text-muted">Loading…</span>}
      </div>
      {item && (
        <div className="flex gap-1">
          {tabs.map(([k, l]) => (
            <button key={k} className={`btn btn-sm ${tab === k ? "btn-primary" : ""}`} onClick={() => go({ tab: k === "ledger" ? "" : k })}>{l}</button>
          ))}
        </div>
      )}
    </div>
  );
}
