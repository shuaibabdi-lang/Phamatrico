"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

type Select = { name: string; label: string; options: { value: string; label: string }[] };

/** Search box, optional date range and selects, all mirrored to the URL so lists render on the server. */
export function ListControls({
  dates, selects = [], placeholder = "Search…", children,
}: { dates?: boolean; selects?: Select[]; placeholder?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [pending, start] = useTransition();

  const push = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    p.delete("page");
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };

  useEffect(() => {
    if (q === (params.get("q") ?? "")) return;
    const t = setTimeout(() => push({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="no-print mb-3 flex flex-wrap items-end gap-2">
      <div className="relative min-w-56 flex-1">
        <input className="input pr-8" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {q && <button type="button" className="absolute inset-y-0 right-2 text-muted" onClick={() => setQ("")} aria-label="Clear search">✕</button>}
      </div>
      {dates && (
        <>
          <label className="text-xs text-muted">From
            <input type="date" className="input mt-1 w-40" value={params.get("from") ?? ""} onChange={(e) => push({ from: e.target.value })} />
          </label>
          <label className="text-xs text-muted">To
            <input type="date" className="input mt-1 w-40" value={params.get("to") ?? ""} onChange={(e) => push({ to: e.target.value })} />
          </label>
        </>
      )}
      {selects.map((s) => (
        <label key={s.name} className="text-xs text-muted">{s.label}
          <select className="input mt-1 w-auto" value={params.get(s.name) ?? ""} onChange={(e) => push({ [s.name]: e.target.value })}>
            {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ))}
      {children}
      {pending && <span className="pb-2 text-xs text-muted">Loading…</span>}
    </div>
  );
}
