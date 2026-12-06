"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ItemHit } from "@/app/(app)/lookup-actions";
import { Modal } from "@/components/dialogs";
import { ItemPicker, PartyPicker } from "@/components/pickers";
import { Field, StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { CURRENCIES, docTotals, dmy, expiryText, lineMath, money, num, round4, today, vatRateFor } from "@/lib/format";
import { checkSupplierInvoice, deleteSupplierInvoices, postSupplierInvoice, saveSupplierInvoice, type SupInvInput } from "./actions";

type Batch = { batch: string; expiry: string; qty: number };
type Line = { itemId: string; code: string; name: string; packSize: number; qty: number; bonus: number; price: number; discPct: number; vatPct: number; batches: Batch[]; unitCost?: number | null };
type Header = Omit<SupInvInput, "lines"> & { no?: string; status?: string; createdByName?: string; postedByName?: string };

export function SupplierInvoiceEditor({ doc, lines: initial }: { doc: Header; lines: Line[] }) {
  const router = useRouter();
  const [h, setH] = useState(doc);
  const [lines, setLines] = useState<Line[]>(initial);
  const [entry, setEntry] = useState<{ item: ItemHit; qty: string; bonus: string; price: string; disc: string; vat: string } | null>(null);
  const [split, setSplit] = useState<Line | null>(null);
  const [dirty, setDirty] = useState(false);
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const posted = h.status === "POSTED";
  const t = docTotals(lines);
  const set = (k: keyof Header) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setH({ ...h, [k]: e.target.value }); setDirty(true); };
  const input = (): SupInvInput => ({ ...h, lines: lines.map(({ itemId, qty, bonus, price, discPct, vatPct, batches }) => ({ itemId, qty, bonus, price, discPct, vatPct, batches })) });

  const pick = (item: ItemHit) => {
    const perPack = round4((item.avgCost || item.lastCost) * item.packSize);
    setEntry({ item, qty: "1", bonus: "0", price: perPack ? String(perPack) : "", disc: "0", vat: String(vatRateFor(item.taxCode)) });
  };

  const addEntry = () => {
    if (!h.supplierName.trim() || !h.reference.trim()) return setFlash({ kind: "error", text: "Enter the supplier name and reference before adding an item." });
    if (!entry) return setFlash({ kind: "error", text: "Choose an item from the list first." });
    const qty = Number(entry.qty), bonus = Number(entry.bonus || 0), price = entry.price.trim() === "" ? NaN : Number(entry.price), disc = Number(entry.disc || 0), vat = Number(entry.vat || 0);
    if (!(qty > 0)) return setFlash({ kind: "error", text: "Enter a quantity greater than zero." });
    if (!(bonus >= 0)) return setFlash({ kind: "error", text: "Enter a valid bonus." });
    if (!(price >= 0)) return setFlash({ kind: "error", text: "Enter a valid unit cost." });
    if (!(disc >= 0 && disc <= 100)) return setFlash({ kind: "error", text: "Discount must be between 0 and 100." });
    setFlash(null);
    setSplit({ itemId: entry.item.id, code: entry.item.code, name: entry.item.name, packSize: entry.item.packSize, qty, bonus, price, discPct: disc, vatPct: vat, batches: [] });
  };

  const save = async () => {
    const r = await call(() => saveSupplierInvoice(input()));
    if (r.ok && r.data) {
      setDirty(false);
      if (!h.id) router.replace(`/purchases/invoices/${r.data.id}`);
      setH((x) => ({ ...x, id: r.data!.id, no: r.data!.no }));
      return r.data.id;
    }
    return null;
  };

  const doPost = async () => {
    const id = !h.id || dirty ? await save() : h.id;
    if (!id) return;
    const c = await checkSupplierInvoice(id);
    if (!c.ok) return setFlash({ kind: "error", text: c.error });
    await post(`post supplier invoice ${h.no ?? ""}`.trim(), (cred) => postSupplierInvoice(id, cred), () => setH((x) => ({ ...x, status: "POSTED" })));
  };

  const del = async () => {
    if (!h.id) return;
    if (!(await confirm("Are you sure you want to delete this supplier invoice? This action cannot be undone."))) return;
    const r = await call(() => deleteSupplierInvoices([h.id!]));
    if (r.ok) router.push("/purchases/invoices");
  };

  const updateLine = (i: number, k: "price" | "discPct" | "vatPct", v: string) => {
    setLines(lines.map((l, j) => (j === i ? { ...l, [k]: Number(v) || 0 } : l)));
    setDirty(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1">Supplier Invoice {h.no ?? "New"} <span className="text-sm font-normal text-muted">| MAIN</span></h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            <StatusBadge status={h.status ?? "DRAFT"} /> User: {h.createdByName ?? "you"}{h.postedByName && <> · Posted by {h.postedByName}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/purchases/invoices" className="btn">Close</Link>
          {!posted && h.id && <button className="btn btn-danger" disabled={pending} onClick={del}>Delete</button>}
          {!posted && <button className="btn" disabled={pending} onClick={save}>Save</button>}
          {!posted && <button className="btn btn-primary" disabled={pending} onClick={doPost}>Post</button>}
        </div>
      </div>
      <FlashMessage flash={flash} />
      {posted && <p className="msg-info">This invoice is posted and is read-only.</p>}

      <div className="card card-pad grid gap-3 md:grid-cols-4">
        <Field label="Date"><input type="date" className="input" value={h.date} onChange={set("date")} disabled={posted} /></Field>
        <Field label="Supplier" className="md:col-span-2">
          <PartyPicker kind="supplier" value={h.supplierName} disabled={posted}
            onPick={(p) => { setH({ ...h, supplierId: p.id, supplierName: p.name }); setDirty(true); }} />
        </Field>
        <Field label="Reference (supplier invoice no.)"><input className="input" value={h.reference} onChange={set("reference")} disabled={posted} /></Field>
        <Field label="Pay due date"><input type="date" className="input" value={h.payDue} onChange={set("payDue")} disabled={posted} /></Field>
        <Field label="Supplier invoice date"><input type="date" className="input" value={h.supplierDate} onChange={set("supplierDate")} disabled={posted} /></Field>
        <Field label="Order no."><input className="input" value={h.orderNo} onChange={set("orderNo")} disabled={posted} /></Field>
        <Field label="GRN no."><input className="input" value={h.grn} onChange={set("grn")} disabled={posted} /></Field>
        <Field label="Purchase code">
          <select className="input" value={h.purchaseCode} onChange={set("purchaseCode")} disabled={posted}><option>PURCHASE-LOCAL</option><option>PURCHASE-IMPORT</option></select>
        </Field>
        <Field label="CU invoice no."><input className="input" value={h.cuNo} onChange={set("cuNo")} disabled={posted} /></Field>
        <Field label="Currency"><select className="input" value={h.currency} onChange={set("currency")} disabled={posted}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Exchange rate"><input className="input" inputMode="decimal" value={h.exchRate} onChange={set("exchRate")} disabled={posted} /></Field>
        <Field label="Comments" className="md:col-span-4"><textarea className="input" rows={2} value={h.comments} onChange={set("comments")} disabled={posted} /></Field>
      </div>

      {!posted && (
        <div className="card card-pad space-y-3">
          <h2 className="h2">Add item</h2>
          <ItemPicker onPick={pick} />
          {entry && (
            <div className="grid items-end gap-2 md:grid-cols-8">
              <div className="md:col-span-2"><div className="label">Item</div><div className="font-semibold">{entry.item.code} · {entry.item.name}</div><div className="text-xs text-muted">Pack of {entry.item.packSize}</div></div>
              <Field label="Qty (packs)"><input className="input" inputMode="decimal" value={entry.qty} onChange={(e) => setEntry({ ...entry, qty: e.target.value })} /></Field>
              <Field label="Bonus (packs)"><input className="input" inputMode="decimal" value={entry.bonus} onChange={(e) => setEntry({ ...entry, bonus: e.target.value })} /></Field>
              <Field label="Price per pack"><input className="input" inputMode="decimal" value={entry.price} onChange={(e) => setEntry({ ...entry, price: e.target.value })} /></Field>
              <Field label="Disc %"><input className="input" inputMode="decimal" value={entry.disc} onChange={(e) => setEntry({ ...entry, disc: e.target.value })} /></Field>
              <Field label="VAT %"><input className="input" inputMode="decimal" value={entry.vat} onChange={(e) => setEntry({ ...entry, vat: e.target.value })} /></Field>
              <button className="btn btn-primary" onClick={addEntry}>Add</button>
            </div>
          )}
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th>ItemCode</th><th>Name</th><th className="num">Units</th><th className="num">Price</th><th className="num">Qty</th>
            <th className="num">Disc%</th><th className="num">VAT%</th><th className="num">NettCost</th><th className="num">Total</th><th />
          </tr></thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={10} className="py-8 text-center text-muted">No items yet.</td></tr>}
            {lines.map((l, i) => {
              const m = lineMath(l.price, l.qty, l.discPct, l.vatPct);
              return (
                <tr key={i}>
                  <td className="font-mono">{l.code}</td>
                  <td>{l.name}
                    {l.batches.map((b, j) => <div key={j} className="text-xs text-muted">Batch {b.batch} · Exp {expiryText(b.expiry.slice(0, 7))} · {num(b.qty)} pcs</div>)}
                  </td>
                  <td className="num">{l.packSize}</td>
                  <td className="num">{posted ? money(l.price) : <input className="input input-sm w-24 text-right" defaultValue={l.price} onBlur={(e) => updateLine(i, "price", e.target.value)} aria-label="Price" />}</td>
                  <td className="num">{num(l.qty)}{l.bonus > 0 && <div className="text-xs text-muted">+{num(l.bonus)} bonus</div>}</td>
                  <td className="num">{posted ? num(l.discPct, 2) : <input className="input input-sm w-16 text-right" defaultValue={l.discPct} onBlur={(e) => updateLine(i, "discPct", e.target.value)} aria-label="Discount" />}</td>
                  <td className="num">{posted ? num(l.vatPct, 2) : <input className="input input-sm w-16 text-right" defaultValue={l.vatPct} onBlur={(e) => updateLine(i, "vatPct", e.target.value)} aria-label="VAT" />}</td>
                  <td className="num">{money(m.net)}</td>
                  <td className="num font-semibold">{money(m.total)}</td>
                  <td>{!posted && <button className="btn btn-ghost btn-sm text-danger" aria-label="Delete line" onClick={async () => {
                    if (await confirm("Are you sure you want to delete this line? This action cannot be undone.")) { setLines(lines.filter((_, j) => j !== i)); setDirty(true); }
                  }}>✕</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex flex-wrap justify-end gap-6 border-t border-line px-4 py-3 text-sm">
          <span>Nett <b className="tabular-nums">{money(t.net)}</b></span>
          <span>Discount <b className="tabular-nums">{money(t.disc)}</b></span>
          <span>Tax <b className="tabular-nums">{money(t.vat)}</b></span>
          <span className="text-base">Total <b className="tabular-nums">{money(t.total)}</b></span>
        </div>
      </div>

      {split && (
        <BatchSplit line={split} onClose={() => setSplit(null)} onCreate={(l) => { setLines([...lines, l]); setSplit(null); setEntry(null); setDirty(true); }} />
      )}
      <p className="text-xs text-muted">Dates are shown as {dmy(today())}. Batches are entered in pieces; each line must be split into batches that add up to (qty + bonus) × pack size.</p>
    </div>
  );
}

function BatchSplit({ line, onClose, onCreate }: { line: Line; onClose: () => void; onCreate: (l: Line) => void }) {
  const recv = round4((line.qty + line.bonus) * line.packSize);
  const [rows, setRows] = useState<Batch[]>([]);
  const sofar = round4(rows.reduce((s, r) => s + r.qty, 0));
  const [qty, setQty] = useState(String(recv));
  const [expiry, setExpiry] = useState("");
  const [batch, setBatch] = useState("");
  const [err, setErr] = useState("");
  const add = () => {
    const q = Number(qty), left = round4(recv - sofar);
    if (!(q > 0)) return setErr("Enter the quantity going into stock, greater than zero.");
    if (q > left + 1e-6) return setErr(`Qty In is more than the ${num(left)} still to receive.`);
    if (!expiry) return setErr("Choose the expiry date from the calendar.");
    if (!batch.trim()) return setErr("Enter the batch number.");
    const next = [...rows, { batch: batch.trim().toUpperCase(), expiry, qty: round4(q) }];
    setRows(next); setErr(""); setBatch(""); setExpiry("");
    setQty(String(round4(recv - next.reduce((s, r) => s + r.qty, 0))));
  };
  const done = Math.abs(sofar - recv) < 1e-6;
  return (
    <Modal title="Stocks Into Store" onClose={onClose} wide>
      <div className="space-y-3">
        <p className="text-sm"><b>{line.code}</b> · {line.name}</p>
        <p className="text-sm text-muted">Qty receiving: <b className="text-ink">{num(recv)}</b> pieces ({num(line.qty)} + {num(line.bonus)} bonus packs × {line.packSize}). Qty in so far: <b className="text-ink">{num(sofar)}</b></p>
        <div className="grid items-end gap-2 sm:grid-cols-5">
          <Field label="Location"><input className="input" readOnly value="L1 · MAIN" /></Field>
          <Field label="Qty in (pieces)"><input className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          <Field label="Expiry date"><input type="date" className="input" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
          <Field label="Batch number"><input className="input" value={batch} onChange={(e) => setBatch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} /></Field>
          <button type="button" className="btn" onClick={add}>Add</button>
        </div>
        {err && <p className="msg-error">{err}</p>}
        <table className="tbl">
          <thead><tr><th>Batch</th><th>Expiry</th><th className="num">Qty</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{r.batch}</td><td>{dmy(r.expiry)}</td><td className="num">{num(r.qty)}</td>
                <td><button className="btn btn-ghost btn-sm text-danger" aria-label="Remove batch" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td></tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end gap-2">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => (done ? onCreate({ ...line, batches: rows }) : setErr(`The batches must add up to ${num(recv)} before you press Create.`))}>Create</button>
        </div>
      </div>
    </Modal>
  );
}
