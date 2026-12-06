"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function OrgFilters({ q, status }: { q: string; status: string }) {
  const router = useRouter();
  const path = usePathname();
  const [text, setText] = useState(q);
  const [pending, start] = useTransition();
  const go = (nq: string, ns: string) => {
    const p = new URLSearchParams();
    if (nq.trim()) p.set("q", nq.trim());
    if (ns) p.set("status", ns);
    start(() => router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false }));
  };
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); go(text, status); }}>
      <input className="input input-sm w-full sm:w-64" placeholder="Search pharmacy name or user email" value={text} onChange={(e) => setText(e.target.value)} />
      <select className="input input-sm w-auto" value={status} onChange={(e) => go(text, e.target.value)}>
        <option value="">All statuses</option>
        <option value="ACTIVE">Active</option>
        <option value="SUSPENDED">Suspended</option>
      </select>
      <button className="btn btn-sm">Search</button>
      {pending && <span className="text-xs text-muted">Loading…</span>}
    </form>
  );
}
