"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PartyPicker } from "@/components/pickers";
import { FlashMessage, type Flash } from "@/components/use-action";

export function StatementFilters({ customer, start, end, printHref }: {
  customer: { id: string; name: string } | null; start: string; end: string; printHref: string | null;
}) {
  const router = useRouter();
  const [c, setC] = useState(customer);
  const [s, setS] = useState(start);
  const [e, setE] = useState(end);
  const [status, setStatus] = useState("");
  const [flash, setFlash] = useState<Flash>(null);
  const apply = () => {
    if (!c) return setFlash({ kind: "error", text: "Customer not found. Type the customer name and choose it from the list." });
    if (!s || !e) return setFlash({ kind: "error", text: "Enter both the start and end dates." });
    if (s > e) return setFlash({ kind: "error", text: "The start date is after the end date." });
    setFlash(null);
    router.push(`/sales/statement?customer=${c.id}&start=${s}&end=${e}`);
  };
  return (
    <div className="no-print mb-3 space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-64 flex-1 text-xs text-muted">Customer
          <div className="mt-1"><PartyPicker kind="customer" value={c?.name ?? ""} includeBlocked={status !== "active"} onPick={(p) => setC({ id: p.id, name: p.name })} /></div>
        </label>
        <label className="text-xs text-muted">Start<input type="date" className="input mt-1 w-40" value={s} onChange={(x) => setS(x.target.value)} /></label>
        <label className="text-xs text-muted">End<input type="date" className="input mt-1 w-40" value={e} onChange={(x) => setE(x.target.value)} /></label>
        <label className="text-xs text-muted">Statement Run Balance<select className="input mt-1 w-auto"><option>Normal Statement</option></select></label>
        <label className="text-xs text-muted">Active Status
          <select className="input mt-1 w-auto" value={status} onChange={(x) => setStatus(x.target.value)}><option value="">All</option><option value="active">Active</option></select>
        </label>
        <button className="btn btn-primary" onClick={apply}>Apply</button>
        <button className="btn" onClick={() => printHref ? window.open(printHref, "_blank") : setFlash({ kind: "error", text: "Apply a statement before printing." })}>Print</button>
      </div>
      <FlashMessage flash={flash} />
    </div>
  );
}
