"use client";

import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { downloadCsv } from "@/components/csv";
import { money } from "@/lib/format";
import { toggleInclusive } from "../actions";
import { ItemForm, type ItemRow } from "../_ui/item-form";

const SIZES = [20, 50, 100];

export function StockManager({ rows }: { rows: ItemRow[]; canEditItems?: boolean }) {
  const { call, flash } = useAction();
  const [size, setSize] = useState(20);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<ItemRow | null>(null);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const view = rows.slice((page - 1) * size, page * size);
  const cols = ["SubGroup", "ItemCode", "Item Name", "PkSz", "Trade", "Retail", "WsalePrc", "LastCost", "AvgCostPerPack", "MinPrice", "MaxPrice", "VAT", "Incl"];
  const exportCsv = () => downloadCsv("stock-manager.csv", cols, rows.map((r) => [
    r.subgroup, r.code, r.description, r.packSize, r.tradePrice.toFixed(2), r.retailPrice.toFixed(2), r.wholesalePrice.toFixed(2),
    (r.lastCost * r.packSize).toFixed(2), (r.avgCost * r.packSize).toFixed(2), r.minPrice.toFixed(2), r.maxPrice.toFixed(2), r.taxCode, r.inclusive ? "Yes" : "No"]));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn" onClick={exportCsv}>Stock Manager Excel</button>
        <label className="text-xs text-muted">Rows <select className="input input-sm ml-1 w-auto" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}>
          {SIZES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <span className="ml-auto text-sm text-muted">{rows.length.toLocaleString()} item(s)</span>
      </div>
      <div className="mb-3"><FlashMessage flash={flash} /></div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>{cols.map((c, i) => <th key={c} className={i >= 3 && i <= 10 ? "num" : ""}>{c}</th>)}<th>Actions</th></tr></thead>
            <tbody>
              {view.length === 0 && <tr><td colSpan={14} className="py-10 text-center text-muted">No items match the search or status.</td></tr>}
              {view.map((r) => (
                <tr key={r.id}>
                  <td>{r.subgroup}</td><td className="font-mono">{r.code}</td><td>{r.description}</td><td className="num">{r.packSize}</td>
                  <td className="num">{money(r.tradePrice)}</td><td className="num">{money(r.retailPrice)}</td><td className="num">{money(r.wholesalePrice)}</td>
                  <td className="num">{money(r.lastCost * r.packSize)}</td><td className="num">{money(r.avgCost * r.packSize)}</td>
                  <td className="num">{money(r.minPrice)}</td><td className="num">{money(r.maxPrice)}</td><td>{r.taxCode}</td>
                  <td><input type="checkbox" defaultChecked={r.inclusive} aria-label={`Include ${r.code}`} onChange={(e) => call(() => toggleInclusive(r.id, e.target.checked))} /></td>
                  <td><button className="btn btn-sm" onClick={() => setEdit(r)} aria-label={`Edit ${r.code}`}>✎</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-sm text-muted">
          <span>{rows.length ? (page - 1) * size + 1 : 0}–{Math.min(page * size, rows.length)} of {rows.length.toLocaleString()}</span>
          <span className="flex gap-1">
            <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
            <button className="btn btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next ›</button>
          </span>
        </div>
      </div>
      {edit && <ItemForm item={edit} lock onClose={() => setEdit(null)} />}
    </>
  );
}
