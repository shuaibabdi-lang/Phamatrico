"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/dialogs";
import { FlashMessage, useAction } from "@/components/use-action";
import { SUBGROUPS, TAX_CODES, round4 } from "@/lib/format";
import { saveItemAction, suggestItemCode } from "../actions";

export type ItemRow = {
  id: string; code: string; description: string; packSize: number; subgroup: string; taxCode: string;
  retailPrice: number; tradePrice: number; wholesalePrice: number; minPrice: number; maxPrice: number;
  lastCost: number; avgCost: number; inclusive: boolean; physical: boolean; controlled: boolean; blocked: boolean;
};

const f4 = (n: number) => String(round4(n));

/** New/edit item. lock: opened from Stock Manager, so name, unit, subgroup and selling/trade prices are fixed. */
export function ItemForm({ item, lock, onClose }: { item?: ItemRow; lock?: boolean; onClose: () => void }) {
  const { call, pending, flash } = useAction();
  const pack0 = item?.packSize ?? 1;
  const avgText0 = f4((item?.avgCost ?? 0) * pack0);
  const [v, setV] = useState({
    name: item?.description ?? "", packSize: String(item?.packSize ?? ""), subgroup: item?.subgroup ?? "Pharmaceutical",
    taxCode: item?.taxCode ?? "VAT 0 %", retailPrice: String(item?.retailPrice ?? 0), tradePrice: String(item?.tradePrice ?? 0),
    wholesalePrice: String(item?.wholesalePrice ?? 0), minPrice: String(item?.minPrice ?? 0), maxPrice: String(item?.maxPrice ?? 0),
    lastCostPerPack: f4((item?.lastCost ?? 0) * pack0), avgCostPerPack: avgText0,
    inclusive: item?.inclusive ?? false, physical: item?.physical ?? true, controlled: item?.controlled ?? false,
  });
  const [code, setCode] = useState(item?.code ?? "");
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  useEffect(() => {
    if (item) return;
    const t = setTimeout(() => (v.name.trim() ? suggestItemCode(v.name).then(setCode) : setCode("")), 250);
    return () => clearTimeout(t);
  }, [v.name, item]);

  const save = () => call(() => saveItemAction({
    name: v.name, packSize: Number(v.packSize), subgroup: v.subgroup, taxCode: v.taxCode,
    retailPrice: Number(v.retailPrice || 0), tradePrice: Number(v.tradePrice || 0), wholesalePrice: Number(v.wholesalePrice || 0),
    minPrice: Number(v.minPrice || 0), maxPrice: Number(v.maxPrice || 0),
    lastCostPerPack: Number(v.lastCostPerPack || 0), avgCostPerPack: Number(v.avgCostPerPack || 0),
    avgChanged: v.avgCostPerPack !== avgText0, inclusive: v.inclusive, physical: v.physical, controlled: v.controlled,
  }, item?.id, lock), () => { if (!item) onClose(); });

  const num = (k: keyof typeof v, label: string) => (
    <div><label className="label">{label}</label><input type="number" step="any" min={0} className="input" value={String(v[k])} onChange={set(k)} /></div>
  );
  return (
    <Modal title={item ? `Edit item ${item.code}` : "New item"} onClose={onClose} wide
      footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn btn-primary" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save"}</button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2"><label className="label">Name</label><input className="input" value={v.name} onChange={set("name")} readOnly={lock} autoFocus={!item} /></div>
        <div><label className="label">Code</label><input className="input font-mono" value={code} readOnly placeholder="Type a name first" /></div>
        <div><label className="label">Unit (pieces per pack)</label><input type="number" step="any" min={0} className="input" value={v.packSize} onChange={set("packSize")} readOnly={lock} /></div>
        <div><label className="label">SubGroup</label>
          <select className="input" value={v.subgroup} onChange={set("subgroup")} disabled={lock}>{SUBGROUPS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="label">Tax</label>
          <select className="input" value={v.taxCode} onChange={set("taxCode")}>{TAX_CODES.map((s) => <option key={s}>{s}</option>)}</select></div>
        {!lock && num("retailPrice", "Selling price (KSh, per pack)")}
        {!lock && num("tradePrice", "Trade price")}
        {num("wholesalePrice", "Wholesale price")}
        {num("minPrice", "Minimum price")}
        {num("maxPrice", "Maximum price")}
        {num("lastCostPerPack", "Last cost per pack")}
        {num("avgCostPerPack", "Average cost per pack")}
      </div>
      <div className="mt-4 flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.inclusive} onChange={set("inclusive")} /> Inclusive</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.physical} onChange={set("physical")} disabled={lock} /> Physical</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.controlled} onChange={set("controlled")} disabled={lock} /> Controlled</label>
      </div>
      <p className="mt-3 text-xs text-muted">Prices are per pack. Costs are entered per pack and stored per piece. Receiving stock re-prices minimum, wholesale and maximum from the Price Formula.</p>
      <div className="mt-3"><FlashMessage flash={flash} /></div>
    </Modal>
  );
}
