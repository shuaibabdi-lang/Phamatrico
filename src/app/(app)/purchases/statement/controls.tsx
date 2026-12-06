"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PartyPicker } from "@/components/pickers";
import { Field } from "@/components/ui";
import { FlashMessage, type Flash } from "@/components/use-action";

export function StatementControls({ supplierId, supplierName, start, end, hasSheet }: { supplierId: string; supplierName: string; start: string; end: string; hasSheet: boolean }) {
  const router = useRouter();
  const [s, setS] = useState({ id: supplierId, name: supplierName, start, end });
  const [flash, setFlash] = useState<Flash>(null);
  const qs = () => new URLSearchParams({ supplier: s.id, start: s.start, end: s.end }).toString();
  const check = () => {
    if (!s.id) return "Supplier not found. Type the supplier name and choose it from the list.";
    if (!s.start || !s.end) return "Enter both the start and end dates.";
    if (s.start > s.end) return "The start date is after the end date.";
    return "";
  };
  return (
    <div className="card card-pad no-print mb-4 space-y-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
        <Field label="Supplier"><PartyPicker kind="supplier" value={s.name} includeBlocked onPick={(p) => setS({ ...s, id: p.id, name: p.name })} /></Field>
        <Field label="Start"><input type="date" className="input" value={s.start} onChange={(e) => setS({ ...s, start: e.target.value })} /></Field>
        <Field label="End"><input type="date" className="input" value={s.end} onChange={(e) => setS({ ...s, end: e.target.value })} /></Field>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => { const e = check(); setFlash(e ? { kind: "error", text: e } : null); if (!e) router.replace(`/purchases/statement?${qs()}`); }}>Apply</button>
          <button className="btn" onClick={() => {
            if (!hasSheet || s.id !== supplierId) return setFlash({ kind: "error", text: "Apply a statement before printing." });
            window.open(`/print/purchases/statement?${qs()}`, "_blank");
          }}>Print</button>
        </div>
      </div>
      <FlashMessage flash={flash} />
    </div>
  );
}
