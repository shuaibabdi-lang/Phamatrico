"use client";

import { useState } from "react";
import type { PriceFormula } from "@/db/schema";
import { FlashMessage, useAction } from "@/components/use-action";
import { savePriceFormula } from "../actions";

export function FormulaForm({ formula }: { formula: PriceFormula }) {
  const { call, pending, flash } = useAction();
  const [f, setF] = useState({ basis: formula.basis, minX: String(formula.minX), wsX: String(formula.wsX), maxX: String(formula.maxX) });
  const factor = (k: "minX" | "wsX" | "maxX", label: string) => (
    <label className="text-xs text-muted">{label}<input type="number" step="0.01" min={0} className="input mt-1 w-36" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <div className="card card-pad mb-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted">Cost basis
          <select className="input mt-1 w-44" value={f.basis} onChange={(e) => setF({ ...f, basis: e.target.value as "avg" | "last" })}>
            <option value="avg">Average cost</option><option value="last">Last cost</option>
          </select></label>
        {factor("minX", "Minimum price factor")}{factor("wsX", "Wholesale price factor")}{factor("maxX", "Maximum price factor")}
        <button className="btn btn-primary" disabled={pending} onClick={() => call(() => savePriceFormula({ basis: f.basis, minX: Number(f.minX), wsX: Number(f.wsX), maxX: Number(f.maxX) }))}>
          {pending ? "Applying…" : "Save and apply to all items"}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">
        Cost basis: {formula.basis === "last" ? "last cost" : "average cost"}. Minimum = cost x {formula.minX}, wholesale = cost x {formula.wsX}, maximum = cost x {formula.maxX}.
        Retail and trade prices are not changed. Items without a cost keep their prices.
      </p>
      <div className="mt-3"><FlashMessage flash={flash} /></div>
    </div>
  );
}
