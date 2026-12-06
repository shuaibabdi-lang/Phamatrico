"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { SUBGROUPS } from "@/lib/format";
import { createStockTakeAction } from "../actions";

export function NewTake({ today }: { today: string }) {
  const router = useRouter();
  const { call, pending, flash } = useAction();
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [subgroup, setSubgroup] = useState("");
  return (
    <div className="card card-pad mb-5">
      <h2 className="h2 mb-3">Start a stock take</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted">Date<input type="date" className="input mt-1 w-44" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="min-w-64 flex-1 text-xs text-muted">Description<input className="input mt-1" value={description} placeholder="e.g. December full count" onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="text-xs text-muted">Scope
          <select className="input mt-1 w-48" value={subgroup} onChange={(e) => setSubgroup(e.target.value)}>
            <option value="">All items</option>{SUBGROUPS.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <button className="btn btn-primary" disabled={pending}
          onClick={() => call(() => createStockTakeAction({ date, description, subgroup: subgroup || null }), (r) => r.data && router.push(`/inventory/stock-takes/${r.data.id}`))}>
          {pending ? "Starting…" : "Start stock take"}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">The system quantity of every batch with stock is snapshotted now. Sales and receipts can continue: on posting, only the counted difference is applied.</p>
      <div className="mt-3"><FlashMessage flash={flash} /></div>
    </div>
  );
}
