"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/dialogs";
import { FlashMessage, useAction } from "@/components/use-action";
import { ItemPicker } from "@/components/pickers";
import { downloadCsv } from "@/components/csv";
import { dmy, expiryText, isUsable, money, num, pcsPer, round4, wp } from "@/lib/format";
import { itemBatches } from "@/app/(app)/lookup-actions";
import { deleteJournals, postJournalsAction, saveJournalAction } from "../actions";

export type JournalRow = {
  id: string; no: number; date: string; itemId: string; code: string; name: string; packSize: number; description: string;
  docType: "EXPIRED" | "EXCESS"; reference: string; note: string; batch: string; expiry: string; io: "IN" | "OUT";
  qty: number; enteredQty: number; pw: "W" | "P"; unitCost: number; total: number; user: string; posted: boolean; postedBy: string;
};

export function JournalsManager({ rows, nextNo, today, user, emptyText }: { rows: JournalRow[]; nextNo: string; today: string; user: string; emptyText: string }) {
  const { call, post, confirm, pending, flash, setFlash } = useAction();
  const [sel, setSel] = useState<string[]>([]);
  const [form, setForm] = useState<{ row?: JournalRow } | null>(null);
  const allOn = rows.length > 0 && rows.every((r) => sel.includes(r.id));
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

  const edit = () => {
    const first = rows.find((r) => sel.includes(r.id));
    if (!first) return setFlash({ kind: "error", text: "Select a journal to edit first." });
    if (first.posted) return setFlash({ kind: "error", text: "Posted journals are locked." });
    setForm({ row: first });
  };
  const del = async () => {
    if (!sel.length) return setFlash({ kind: "error", text: "Select a journal to delete first." });
    const drafts = rows.filter((r) => sel.includes(r.id) && !r.posted);
    if (!drafts.length) return setFlash({ kind: "error", text: "Posted journals cannot be deleted." });
    if (await confirm(`Are you sure you want to delete ${drafts.length} journal(s)? This action cannot be undone.`)) call(() => deleteJournals(sel), () => setSel([]));
  };
  const doPost = () => {
    const ids = rows.filter((r) => sel.includes(r.id) && !r.posted).map((r) => r.id);
    if (!ids.length) return setFlash({ kind: "error", text: "Select an unposted journal to post." });
    post(`post ${ids.length} journal(s)`, (v) => postJournalsAction(ids, v), () => setSel([]));
  };
  const exportCsv = () => {
    downloadCsv("inventory-journals.csv",
      ["Date", "DocNum", "ItemCode", "ItemName", "Description", "Batch", "Expiry", "I/O", "Qty", "P/W", "Unit Cost", "Cost", "UserName", "Batched", "Branch"],
      rows.map((r) => [dmy(r.date), r.no, r.code, r.name, r.description, r.batch, expiryText(r.expiry), r.io, r.qty, r.pw, r.unitCost, r.total.toFixed(2), r.user, r.posted ? "Yes" : "No", "MAIN"]));
    setFlash({ kind: "ok", text: `Exported ${rows.length} journal(s).` });
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => setForm({})}>+ New</button>
        <button className="btn" onClick={edit}>Edit</button>
        <button className="btn btn-danger" onClick={del} disabled={pending}>Delete</button>
        <button className="btn btn-teal" onClick={doPost} disabled={pending}>Post</button>
        <button className="btn" onClick={exportCsv}>Export</button>
        <span className="ml-auto text-sm text-muted">{rows.length} journal(s)</span>
      </div>
      <div className="mb-3"><FlashMessage flash={flash} /></div>
      <div className="card overflow-hidden"><div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : rows.map((r) => r.id))} aria-label="Select all" /></th>
            <th>Date</th><th>DocNum</th><th>ItemCode</th><th>ItemName</th><th>Description</th><th>Batch</th><th>Expiry</th><th>I/O</th>
            <th className="num">Qty</th><th>P/W</th><th className="num">Cost</th><th>UserName</th><th>Batched</th><th>Branch</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={15} className="py-10 text-center text-muted">{emptyText}</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={`cursor-pointer ${sel.includes(r.id) ? "bg-primary/5" : ""}`} onClick={() => setSel([r.id])}>
                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                <td>{dmy(r.date)}</td><td className="font-mono">{r.no}</td><td className="font-mono">{r.code}</td><td>{r.name}</td>
                <td>{r.description}{r.reference && <div className="text-xs text-muted">Ref {r.reference}</div>}</td>
                <td>{r.batch || "—"}</td><td>{expiryText(r.expiry)}</td>
                <td><span className={r.io === "IN" ? "text-success" : "text-danger"}>{r.io}</span></td>
                <td className="num">{r.pw === "P" ? num(r.qty) : wp(r.qty, r.packSize)}</td><td>{r.pw}</td>
                <td className="num">{money(r.total)}</td><td>{r.user}</td>
                <td><span title={r.posted ? `Posted by ${r.postedBy}` : "Not posted"} className={`inline-block h-2.5 w-2.5 rounded-full ${r.posted ? "bg-success" : "bg-line"}`} /></td>
                <td>MAIN</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></div>
      {form && <JournalForm row={form.row} nextNo={nextNo} today={today} user={user} onClose={() => setForm(null)} />}
    </>
  );
}

type Pick = { id: string; code: string; name: string; packSize: number; avgCost: number; lastCost: number };
type BatchOpt = { batch: string; expiry: string; qty: number };

function JournalForm({ row, nextNo, today, user, onClose }: { row?: JournalRow; nextNo: string; today: string; user: string; onClose: () => void }) {
  const { call, pending, flash } = useAction();
  const [adj, setAdj] = useState<"EXPIRED" | "EXCESS">(row?.docType ?? "EXPIRED");
  const [date, setDate] = useState(row?.date ?? today);
  const [reference, setReference] = useState(row?.reference ?? "");
  const [item, setItem] = useState<Pick | null>(row ? { id: row.itemId, code: row.code, name: row.name, packSize: row.packSize, avgCost: row.io === "OUT" ? row.unitCost : 0, lastCost: 0 } : null);
  const [loaded, setLoaded] = useState<{ itemId: string; list: BatchOpt[] }>({ itemId: "", list: [] });
  const batches = item && loaded.itemId === item.id ? loaded.list : [];
  const [batchKey, setBatchKey] = useState(row && row.io === "OUT" ? `${row.batch}|${row.expiry}` : "");
  const [batch, setBatch] = useState(row && row.io === "IN" ? row.batch : "");
  const [expiry, setExpiry] = useState(row && row.io === "IN" ? expiryText(row.expiry) : "");
  const [qty, setQty] = useState(String(row?.enteredQty ?? 1));
  const [pw, setPw] = useState<"W" | "P">(row?.pw ?? "W");
  const [unitCost, setUnitCost] = useState(String(row?.unitCost ?? 0));
  const [note, setNote] = useState(row?.note ?? "");

  useEffect(() => {
    if (!item) return;
    itemBatches(item.id).then((b) => setLoaded({ itemId: item.id, list: b.filter((x) => x.qty > 0) }));
  }, [item]);

  const pack = item?.packSize ?? 1;
  const unit = adj === "EXPIRED" ? (item ? item.avgCost || item.lastCost : 0) : Number(unitCost || 0);
  const total = round4(Number(qty || 0) * pcsPer(pw, pack) * unit);

  const save = () => call(() => saveJournalAction({
    date, reference, adj, itemId: item?.id ?? "", batchKey, batch, expiry, qty: Number(qty), pw, unitCost: Number(unitCost), note,
  }, row?.id), () => { if (!row) onClose(); });

  return (
    <Modal wide title={row ? `Inventory Journal ${row.no}` : "New Inventory Journal"} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn btn-primary" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save"}</button></>}>
      <div className="mb-4 flex flex-wrap gap-4 text-xs text-muted">
        <span>Journal No: <b className="text-ink">{row?.no ?? nextNo}</b></span><span>Status: <b className="text-ink">Open</b></span><span>User: <b className="text-ink">{row?.user ?? user}</b></span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">Journal Date</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label className="label">Reference</label><input className="input" maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
        <div><label className="label">Adjustment</label>
          <select className="input" value={adj} onChange={(e) => setAdj(e.target.value as "EXPIRED" | "EXCESS")}>
            <option value="EXPIRED">Remove expired stock (OUT)</option><option value="EXCESS">Receive excess stock (IN)</option>
          </select></div>
        <div className="sm:col-span-3"><label className="label">Item</label>
          {item ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
              <span className="font-mono">{item.code}</span><span className="flex-1">{item.name}</span><span className="text-muted">pack {item.packSize}</span>
              <button className="btn btn-sm" onClick={() => { setItem(null); setBatchKey(""); }}>Change</button>
            </div>
          ) : <ItemPicker autoFocus onPick={(h) => { setItem(h); setBatchKey(""); if (adj === "EXCESS") setUnitCost(String(h.avgCost || h.lastCost)); }} />}
        </div>
        {adj === "EXPIRED" ? (
          <div className="sm:col-span-3"><label className="label">Batch to remove</label>
            <select className="input" value={batchKey} onChange={(e) => setBatchKey(e.target.value)} disabled={!item}>
              <option value="">{item && !batches.length ? "No stock in any batch" : "Choose a batch"}</option>
              {batches.map((b) => (
                <option key={b.batch + b.expiry} value={`${b.batch}|${b.expiry}`}>
                  {b.batch || "(no batch)"} · exp {b.expiry ? expiryText(b.expiry) : "none"} · {wp(b.qty, pack)} left{b.expiry && !isUsable(b.expiry, today) ? " · EXPIRED" : ""}
                </option>
              ))}
            </select></div>
        ) : (
          <>
            <div><label className="label">Batch number</label><input className="input uppercase" maxLength={40} value={batch} onChange={(e) => setBatch(e.target.value)} /></div>
            <div><label className="label">Expiry (mm/yyyy)</label><input className="input" placeholder="01/2028" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div>
            <div />
          </>
        )}
        <div><label className="label">Quantity {item && <span className="font-normal">(pack {pack})</span>}</label>
          <div className="flex gap-2">
            <input type="number" step="any" min={0} className="input" value={qty} onChange={(e) => setQty(e.target.value)} />
            <select className="input w-20" value={pw} onChange={(e) => setPw(e.target.value as "W" | "P")}><option>W</option><option>P</option></select>
          </div></div>
        <div><label className="label">Unit Cost (per piece)</label>
          <input type="number" step="any" min={0} className="input" value={adj === "EXPIRED" ? String(round4(unit)) : unitCost} readOnly={adj === "EXPIRED"} onChange={(e) => setUnitCost(e.target.value)} /></div>
        <div><label className="label">Total Cost</label><input className="input" readOnly value={money(total)} /></div>
        <div className="sm:col-span-3"><label className="label">Note (optional)</label><input className="input" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      <p className="mt-3 text-xs text-muted">The journal is saved as a draft and changes stock only when it is posted. Removals are valued at the average cost when posted.</p>
      <div className="mt-3"><FlashMessage flash={flash} /></div>
    </Modal>
  );
}
