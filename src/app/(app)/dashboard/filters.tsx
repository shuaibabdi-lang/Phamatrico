"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type Opt = { value: string; label: string };

export function DashTabs({ tab }: { tab: string }) {
  const tabs = [["sales", "Sales report"], ["purchase", "Purchase report"], ["analysis", "Analysis report"]];
  return (
    <div className="no-print mb-4 inline-flex rounded-lg border border-line bg-surface p-1">
      {tabs.map(([k, l]) => (
        <Link key={k} href={`/dashboard?tab=${k}`} className={`rounded-md px-4 py-1.5 text-sm font-semibold ${tab === k ? "bg-primary-fill text-primary-fill-ink" : "text-muted hover:text-ink"}`}>{l}</Link>
      ))}
    </div>
  );
}

/** Quick range + From/To + dimension selects, mirrored to the URL. Typing a date switches to Custom. */
export function DashFilters({ quick, from, to, quickOptions, selects = [] }: {
  quick: string; from: string; to: string; quickOptions: Opt[]; selects?: { name: string; label: string; value: string; options: Opt[] }[];
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const push = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };
  const field = "flex min-w-0 flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted";
  return (
    <div className="no-print card grid grid-cols-2 items-end gap-2 p-3 sm:flex sm:flex-wrap">
      <label className={field}>Period
        <select className="input input-sm sm:w-36" value={quick} onChange={(e) => push({ q: e.target.value, from: "", to: "" })}>
          {quickOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <label className={field}>From
        <input type="date" className="input input-sm sm:w-36" value={from} onChange={(e) => e.target.value && push({ q: "custom", from: e.target.value, to })} />
      </label>
      <label className={field}>To
        <input type="date" className="input input-sm sm:w-36" value={to} onChange={(e) => e.target.value && push({ q: "custom", from, to: e.target.value })} />
      </label>
      {selects.map((s) => (
        <label key={s.name} className={field}>{s.label}
          <select className="input input-sm sm:w-40" value={s.value} onChange={(e) => push({ [s.name]: e.target.value })}>
            <option value="">All</option>
            {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ))}
      <div className="flex items-center gap-2 sm:ml-auto">
        {pending && <span className="text-xs text-muted">Updating…</span>}
        <button type="button" className="btn btn-sm btn-ghost text-muted hover:text-ink" onClick={() => start(() => router.replace(`${path}?tab=${params.get("tab") ?? "sales"}`))}>↺ Reset</button>
      </div>
    </div>
  );
}

export function PrintButton() {
  return <button type="button" className="btn no-print" onClick={() => window.print()}>Print report</button>;
}
