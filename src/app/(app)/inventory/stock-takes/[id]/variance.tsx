"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { downloadCsv } from "@/components/csv";
import { expiryText, money, round4, wp } from "@/lib/format";
import { cancelStockTakeAction, postStockTakeAction } from "../../actions";
import type { TakeData } from "../../_ui/take-data";

export function VarianceReport({ data, canCount }: { data: TakeData; canCount: boolean }) {
  const { call, post, confirm, pending, flash } = useAction();
  const [show, setShow] = useState<"all" | "var" | "uncounted">("var");
  const [q, setQ] = useState("");
  const open = data.take.status === "COUNTING";
  const lines = useMemo(() => data.lines.map((l) => {
    const variance = l.countedQty == null ? null : round4(l.countedQty - l.systemQty);
    return { ...l, variance, value: variance == null ? 0 : variance * l.unitCost };
  }), [data.lines]);
  const view = lines.filter((l) =>
    (show === "all" || (show === "var" ? l.variance != null && Math.abs(l.variance) > 1e-9 : l.countedQty == null)) &&
    (!q || `${l.code} ${l.name} ${l.batch}`.toLowerCase().includes(q.toLowerCase())));
  const uncounted = lines.filter((l) => l.countedQty == null).length;
  const gain = lines.reduce((s, l) => s + (l.value > 0 ? l.value : 0), 0);
  const loss = lines.reduce((s, l) => s + (l.value < 0 ? l.value : 0), 0);

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {[["Lines", lines.length.toLocaleString()], ["Not counted", uncounted.toLocaleString()], ["Surplus value", "KSh " + money(gain)], ["Shortage value", "KSh " + money(-loss)]].map(([k, v]) => (
          <div key={k} className="card card-pad"><div className="text-xs font-semibold uppercase text-muted">{k}</div><div className="mt-1 text-xl font-bold tabular-nums">{v}</div></div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="Search item or batch" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
          <option value="var">Only variances</option><option value="uncounted">Only uncounted</option><option value="all">All lines</option>
        </select>
        <button className="btn" onClick={() => downloadCsv(`stock-take-${data.take.no}.csv`,
          ["ItemCode", "ItemName", "Batch", "Expiry", "System (pcs)", "Counted (pcs)", "Variance (pcs)", "Unit cost", "Variance value"],
          lines.map((l) => [l.code, l.name, l.batch, expiryText(l.expiry), l.systemQty, l.countedQty ?? "", l.variance ?? "", l.unitCost, l.value.toFixed(2)]))}>Export CSV</button>
        <span className="flex-1" />
        {open && canCount && <Link className="btn" href={`/inventory/stock-entry?take=${data.take.id}`}>Enter counts</Link>}
        {open && <button className="btn btn-danger" disabled={pending} onClick={async () => {
          if (await confirm(`Cancel stock take ${data.take.no}? Counts are kept for reference, and nothing is written to stock.`, { title: "Cancel stock take", ok: "Cancel stock take" })) call(() => cancelStockTakeAction(data.take.id));
        }}>Cancel take</button>}
        {open && <button className="btn btn-teal" disabled={pending} onClick={() => post(`post stock take ${data.take.no}`, (v) => postStockTakeAction(data.take.id, v))}>Post</button>}
      </div>
      <div className="mb-3"><FlashMessage flash={flash} /></div>
      <div className="card overflow-hidden"><div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>ItemCode</th><th>Item Name</th><th>Batch</th><th>Expiry</th><th className="num">System</th><th className="num">Counted</th><th className="num">Variance</th><th className="num">Value at cost</th><th>Counted by</th></tr></thead>
          <tbody>
            {view.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-muted">{show === "var" ? "No variances." : show === "uncounted" ? "Every line is counted." : "No lines."}</td></tr>}
            {view.map((l) => (
              <tr key={l.id}>
                <td className="font-mono">{l.code}</td><td>{l.name}</td><td>{l.batch || "-"}</td><td>{expiryText(l.expiry)}</td>
                <td className="num">{wp(l.systemQty, l.packSize)}</td>
                <td className="num">{l.countedQty == null ? <span className="text-muted">—</span> : wp(l.countedQty, l.packSize)}</td>
                <td className={`num ${l.variance && l.variance > 0 ? "text-success" : l.variance && l.variance < 0 ? "text-danger" : ""}`}>{l.variance == null ? "" : wp(l.variance, l.packSize)}</td>
                <td className="num">{l.variance == null ? "" : money(l.value)}</td><td>{l.countedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></div>
      <p className="mt-3 text-xs text-muted">Posting writes a Stock Take movement for each variance against the live batch balance. Surplus comes in at the current average cost without changing it; a shortage never takes a batch below zero.</p>
    </>
  );
}
