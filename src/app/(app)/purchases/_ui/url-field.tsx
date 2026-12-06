"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

/** A date input or checkbox mirrored to one URL search param (lists render on the server). */
export function UrlField({ name, label, type = "date", fallback = "" }: { name: string; label: string; type?: "date" | "checkbox"; fallback?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  const value = params.get(name) ?? fallback;
  const push = (v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(name, v); else p.delete(name);
    start(() => router.replace(`${path}?${p}`, { scroll: false }));
  };
  if (type === "checkbox") {
    return (
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" checked={value === "1"} onChange={(e) => push(e.target.checked ? "1" : "")} /> {label}
      </label>
    );
  }
  return (
    <label className="text-xs text-muted">{label}
      <input type="date" className="input mt-1 w-40" value={value} onChange={(e) => push(e.target.value)} />
    </label>
  );
}
