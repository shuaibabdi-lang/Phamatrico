"use client";

import { useEffect, useRef, useState } from "react";
import { searchCustomers, searchItems, searchSuppliers, type ItemHit, type PartyHit } from "@/app/(app)/lookup-actions";
import { money, wp } from "@/lib/format";

function useSearch<T>(fn: (q: string) => Promise<T[]>, q: string, open: boolean) {
  const [hits, setHits] = useState<T[]>([]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => fn(q).then((r) => live && setHits(r)), 200);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open]);
  return hits;
}

function Dropdown({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.parentElement?.contains(e.target as Node) && onClose();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return <div ref={ref} className="card absolute left-0 top-full z-40 mt-1 max-h-80 min-w-full overflow-auto shadow-xl">{children}</div>;
}

/** Item search with stock and price columns. Arrow keys + Enter, or click. */
export function ItemPicker({ onPick, placeholder = "Search item by code, name or barcode", autoFocus, disabled }: {
  onPick: (item: ItemHit) => void; placeholder?: string; autoFocus?: boolean; disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const hits = useSearch(searchItems, q, open);
  const pick = (h: ItemHit) => { onPick(h); setQ(""); setOpen(false); };
  return (
    <div className="relative">
      <input
        className="input" value={q} placeholder={placeholder} autoFocus={autoFocus} disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setIdx(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx(Math.min(idx + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setIdx(Math.max(idx - 1, 0)); }
          if (e.key === "Enter" && hits[idx]) { e.preventDefault(); pick(hits[idx]); }
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && hits.length > 0 && (
        <Dropdown onClose={() => setOpen(false)}>
          <table className="tbl min-w-[720px] text-xs">
            <thead><tr><th>ItemCode</th><th>ItemName</th><th className="num">PKz</th><th className="num">Stock</th><th className="num">Min(P)</th><th className="num">Min</th><th className="num">WSale</th></tr></thead>
            <tbody>
              {hits.map((h, i) => (
                <tr key={h.id} onMouseDown={(e) => { e.preventDefault(); pick(h); }} className={`cursor-pointer ${i === idx ? "bg-primary/10" : ""}`}>
                  <td className="font-mono">{h.code}</td><td>{h.name}</td><td className="num">{h.packSize}</td>
                  <td className={`num ${h.stock < 10 ? "text-danger" : ""}`}>{wp(h.stock, h.packSize)}</td>
                  <td className="num">{money(h.tradePrice)}</td><td className="num">{money(h.minPrice)}</td><td className="num">{money(h.wholesalePrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dropdown>
      )}
    </div>
  );
}

/** Customer or supplier type-ahead. */
export function PartyPicker({ kind, value, onPick, customerType, includeBlocked, disabled, placeholder }: {
  kind: "customer" | "supplier"; value: string; onPick: (p: PartyHit) => void;
  customerType?: "cash" | "sales"; includeBlocked?: boolean; disabled?: boolean; placeholder?: string;
}) {
  const [q, setQ] = useState(value);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) { setLastValue(value); setQ(value); }
  const fn = (s: string) => (kind === "customer" ? searchCustomers(s, { type: customerType, includeBlocked }) : searchSuppliers(s, { includeBlocked }));
  const hits = useSearch(fn, q === value ? "" : q, open);
  const pick = (h: PartyHit) => { onPick(h); setQ(h.name); setOpen(false); };
  return (
    <div className="relative">
      <input
        className="input" value={q} disabled={disabled}
        placeholder={placeholder ?? (kind === "customer" ? "Type the customer name or code" : "Type the supplier name or code")}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setIdx(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx(Math.min(idx + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setIdx(Math.max(idx - 1, 0)); }
          if (e.key === "Enter" && hits[idx]) { e.preventDefault(); pick(hits[idx]); }
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && hits.length > 0 && (
        <Dropdown onClose={() => setOpen(false)}>
          {hits.map((h, i) => (
            <button type="button" key={h.id} onMouseDown={(e) => { e.preventDefault(); pick(h); }}
              className={`flex w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm hover:bg-surface-2 ${i === idx ? "bg-primary/10" : ""}`}>
              <span><span className="font-mono text-xs text-muted">{h.code}</span> {h.name}{h.blocked && <span className="ml-1 text-xs text-danger">(blocked)</span>}</span>
              <span className="text-xs tabular-nums text-muted">Bal {money(h.balance)}</span>
            </button>
          ))}
        </Dropdown>
      )}
    </div>
  );
}
