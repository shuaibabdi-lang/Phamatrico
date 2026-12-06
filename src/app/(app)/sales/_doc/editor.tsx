"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ItemPicker, PartyPicker } from "@/components/pickers";
import { FlashMessage, useAction } from "@/components/use-action";
import { Modal } from "@/components/dialogs";
import { StatusBadge } from "@/components/ui";
import { addDays, dmy, expiryText, lineMath, money, num, PAY_TERMS, pcsPer, round2, vatRateFor, wp } from "@/lib/format";
import { MODULES, isBelowMin, type DocPayload } from "@/lib/sales-core";
import type { ItemHit, PartyHit } from "@/app/(app)/lookup-actions";
import { copyToQuotation, deleteSalesDocs, itemSalesHistory, listPendingQuotes, markPrinted, postSalesDoc, saveSalesDoc } from "./actions";
import type { EditorLine, EditorProps } from "./load";

const METHODS = ["Cash", "M-Pesa", "Card", "Cheque"];

export function DocEditor(props: EditorProps) {
  const { kind } = props;
  const conf = MODULES[kind];
  const router = useRouter();
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const readOnly = props.status === "POSTED";
  const [h, setH] = useState(props.header);
  const [customer, setCustomer] = useState(props.customer);
  const [walkIn, setWalkIn] = useState(kind === "QUOTE" && !props.customer && !!props.header.customerName);
  const [lines, setLines] = useState<EditorLine[]>(props.lines);
  const [entry, setEntry] = useState<{ item: ItemHit; qty: number; bonus: number; pw: "W" | "P"; price: number; discPct: number; vatPct: number } | null>(null);
  const [showPay, setShowPay] = useState(h.tendered != null);
  const [history, setHistory] = useState<{ name: string; rows: Awaited<ReturnType<typeof itemSalesHistory>> } | null>(null);
  const [quotePick, setQuotePick] = useState(false);
  const [rxFor, setRxFor] = useState<string | null>(null);
  const [notice] = useState(props.notice);

  const set = <K extends keyof typeof h>(k: K, v: (typeof h)[K]) => setH((x) => ({ ...x, [k]: v }));
  const totals = useMemo(() => {
    const t = { base: 0, disc: 0, net: 0, vat: 0, total: 0, cost: 0 };
    for (const l of lines) {
      const m = lineMath(l.price, l.qty, l.discPct, l.vatPct);
      t.base += m.base; t.disc += m.disc; t.net += m.net; t.vat += m.vat; t.total += m.total;
      t.cost += l.cost * l.qty * pcsPer(l.pw, l.packSize);
    }
    return { ...t, total: round2(t.total) };
  }, [lines]);
  const belowMin = lines.some((l) => isBelowMin(l, { minPrice: l.minPrice, packSize: l.packSize }));

  // Stock left for each line after the lines above it (pieces), for the Avail column.
  const avail = useMemo(() => {
    const left = new Map<string, number>();
    return lines.map((l) => {
      const start = left.has(l.itemId) ? left.get(l.itemId)! : l.stock;
      const a = start / pcsPer(l.pw, l.packSize);
      left.set(l.itemId, start - (l.qty + l.bonus) * pcsPer(l.pw, l.packSize));
      return a;
    });
  }, [lines]);

  const priceFor = (it: ItemHit, pw: "W" | "P") => {
    const pack = h.pricing === "RETAIL" ? it.retailPrice : it.wholesalePrice || it.retailPrice;
    return round2(pw === "P" ? pack / (it.packSize || 1) : pack);
  };

  const pickItem = (it: ItemHit) => setEntry({ item: it, qty: 1, bonus: 0, pw: "W", price: priceFor(it, "W"), discPct: 0, vatPct: vatRateFor(it.taxCode) });
  const addLine = () => {
    if (!entry) return setFlash({ kind: "error", text: "An Item must be selected first" });
    if (!(entry.qty > 0) || !(entry.price >= 0)) return setFlash({ kind: "error", text: kind === "QUOTE" ? "Select an inventory item and enter a valid quantity and price." : "Enter a valid quantity and price." });
    if (entry.discPct < 0 || entry.discPct > 100) return setFlash({ kind: "error", text: "Disc% cannot be more than 100." });
    const it = entry.item;
    setLines((ls) => [...ls, {
      key: crypto.randomUUID(), itemId: it.id, code: it.code, name: it.name, packSize: it.packSize, pw: entry.pw, qty: entry.qty, bonus: entry.bonus,
      price: entry.price, discPct: entry.discPct, vatPct: entry.vatPct, requested: null, rx: "", sourceLineId: null, batch: "", expiry: "",
      minPrice: it.minPrice, stock: it.stock, cost: it.avgCost || it.lastCost,
    }]);
    setEntry(null);
    setFlash(null);
  };
  const updLine = (key: string, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const payload = (): DocPayload => ({
    date: h.date, customerId: walkIn ? null : customer?.id ?? null, customerName: walkIn ? h.customerName : customer?.name ?? "",
    salesRep: h.salesRep, reference: h.reference, orderNo: h.orderNo, payTerm: h.payTerm, pricing: h.pricing, cuNo: h.cuNo,
    method: h.method, tendered: kind === "CASH_INV" ? h.tendered : null, expiry: h.expiry, comments: h.comments, reason: h.reason,
    deliveredBy: h.deliveredBy, sourceDocId: h.sourceDocId,
    lines: lines.map((l) => ({ itemId: l.itemId, pw: l.pw, qty: l.qty, bonus: l.bonus, price: l.price, discPct: l.discPct, vatPct: l.vatPct, requested: l.requested, rx: l.rx })),
  });

  const save = async () => {
    const r = await call(() => saveSalesDoc(kind, props.id, payload()));
    if (r.ok && r.data && !props.id) router.replace(`${conf.route}/${r.data.id}`);
    return r;
  };

  const printDoc = async (id: string) => {
    let copy = props.printed + 1;
    if (kind === "CASH_INV" || kind === "SALES_INV") {
      const r = await markPrinted(id);
      if (r.ok && r.data) copy = r.data.copy;
    }
    window.open(`/print/sales/doc/${id}?copy=${copy}`, "_blank");
  };

  const doPost = async () => {
    const s = await save();
    if (!s.ok || !s.data) return;
    const { id, no } = s.data;
    if (belowMin && !props.canBelowMin) return setFlash({ kind: "error", text: "Cannot sell below minimum price" });
    const label = `post ${conf.single} ${no}${belowMin ? " at a price below minimum" : ""}`;
    const r = await post(label, (cred) => postSalesDoc(kind, id, cred));
    if (r?.ok) {
      if (await confirm("Print this document now, or cancel to close.", { title: `${conf.title} ${no} posted`, ok: "Print" })) await printDoc(id);
    }
  };

  const doDelete = async () => {
    if (!props.id) return;
    if (!(await confirm(`Are you sure you want to delete ${conf.single} ${props.no}? This action cannot be undone.`))) return;
    const r = await call(() => deleteSalesDocs(kind, [props.id!]));
    if (r.ok) router.push(conf.route);
  };

  const doConvert = async () => {
    const r = await call(() => copyToQuotation(payload()));
    if (r.ok && r.data) setFlash({ kind: "info", text: `A new quotation ${r.data.no} was created from these items.` });
  };

  const pickCustomer = (c: PartyHit) => {
    setCustomer({ id: c.id, code: c.code, name: c.name, pin: c.pin, creditLimit: c.creditLimit, balance: c.balance, payTerm: c.payTerm ?? "Cash on Delivery", registered: !!c.registered, customerType: c.customerType ?? "cash" });
    set("payTerm", c.payTerm ?? "Cash on Delivery");
  };

  const showHistory = async (l: EditorLine) => setHistory({ name: `${l.code} ${l.name}`, rows: await itemSalesHistory(l.itemId, customer?.id) });

  return (
    <div className="space-y-4">
      {/* Title bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={conf.route} className="btn btn-sm">‹ {conf.listTitle}</Link>
          <h1 className="h1">{conf.title} {props.no}</h1>
          <StatusBadge status={props.status} />
          {props.sourceNo && <span className="badge badge-muted">From {props.sourceNo}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {kind !== "QUOTE" && !readOnly && !props.id && <button className="btn" onClick={() => setQuotePick(true)}>New from quotation</button>}
          {kind === "QUOTE" && props.id && <Link className="btn" href={`${conf.route}/new?copy=${props.id}`}>Clone</Link>}
          {kind !== "QUOTE" && props.id && <Link className="btn" href={`${conf.route}/new?copy=${props.id}`}>Copy invoice</Link>}
          {kind !== "QUOTE" && <button className="btn" onClick={doConvert} disabled={pending}>Copy to Quotation</button>}
          {!readOnly && props.id && <button className="btn btn-danger" onClick={doDelete} disabled={pending}>Delete</button>}
          {props.id && <button className="btn" onClick={() => printDoc(props.id!)}>Print</button>}
          {!readOnly && <button className="btn" onClick={save} disabled={pending}>Save</button>}
          {!readOnly && <button className="btn btn-primary" onClick={doPost} disabled={pending}>Post</button>}
        </div>
      </div>
      {notice && <p className="msg-info">{notice}</p>}
      {readOnly && <p className="msg-info">This {kind === "QUOTE" ? "quotation is posted and locked" : "invoice is posted and is read-only"}. Posted by {props.postedBy} {props.time ? `at ${props.time}` : ""}.</p>}
      <FlashMessage flash={flash} />

      {/* Header */}
      <div className="card card-pad grid gap-4 md:grid-cols-4">
        <div className="md:col-span-2">
          <label className="label">Customer</label>
          {kind === "QUOTE" && (
            <label className="mb-1 flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={walkIn} disabled={readOnly} onChange={(e) => { setWalkIn(e.target.checked); if (e.target.checked) setCustomer(null); }} />
              Non-registered / Walk-in customer
            </label>
          )}
          {walkIn ? (
            <input className="input" placeholder="Non-registered customer name" value={h.customerName} disabled={readOnly} onChange={(e) => set("customerName", e.target.value)} />
          ) : (
            <PartyPicker kind="customer" value={customer?.name ?? ""} onPick={pickCustomer} disabled={readOnly || lines.some((l) => l.requested != null)}
              customerType={conf.customerType} includeBlocked={kind === "QUOTE"} />
          )}
          {customer && (
            <p className="mt-1 text-xs text-muted">
              {customer.code} · PIN {customer.pin || "—"} · Credit Limit: {money(customer.creditLimit)} · Balance: <b className="text-ink">{money(customer.balance)}</b>
              {!customer.registered && " · not registered"}
            </p>
          )}
        </div>
        <div>
          <label className="label">Date</label>
          <input type="date" className="input" value={h.date} disabled={readOnly} onChange={(e) => {
            set("date", e.target.value);
            if (kind === "QUOTE" && !props.id) set("expiry", addDays(e.target.value, 30));
          }} />
        </div>
        {kind === "QUOTE" ? (
          <div><label className="label">Quote expires</label><input type="date" className="input" value={h.expiry ?? ""} disabled={readOnly} onChange={(e) => set("expiry", e.target.value)} /></div>
        ) : (
          <div><label className="label">Payterms</label>
            <select className="input" value={h.payTerm} disabled={readOnly} onChange={(e) => set("payTerm", e.target.value)}>
              {PAY_TERMS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
        )}
        <div><label className="label">Sales Rep</label>
          <select className="input" value={h.salesRep} disabled={readOnly} onChange={(e) => set("salesRep", e.target.value)}>
            <option value="" />
            {[...new Set([...props.reps, h.salesRep].filter(Boolean))].map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div><label className="label">{kind === "QUOTE" ? "RefNo" : "Reference"}</label><input className="input" value={h.reference} disabled={readOnly} onChange={(e) => set("reference", e.target.value)} /></div>
        <div><label className="label">Pricing Mode</label>
          <select className="input" value={h.pricing} disabled={readOnly} onChange={(e) => {
            const v = e.target.value as "WHOLESALE" | "RETAIL";
            set("pricing", v);
            if (entry) setEntry({ ...entry, price: round2((v === "RETAIL" ? entry.item.retailPrice : entry.item.wholesalePrice || entry.item.retailPrice) / (entry.pw === "P" ? entry.item.packSize : 1)) });
          }}>
            <option value="WHOLESALE">WHOLESALEPRICE</option><option value="RETAIL">RETAILPRICE</option>
          </select>
        </div>
        {kind === "QUOTE" ? (
          <div><label className="label">OrderNo</label><input className="input" value={h.orderNo} disabled={readOnly} onChange={(e) => set("orderNo", e.target.value)} /></div>
        ) : (
          <div><label className="label">CU Invoice No</label><input className="input" value={h.cuNo} disabled={readOnly} onChange={(e) => set("cuNo", e.target.value)} /></div>
        )}
        {kind === "QUOTE" && (
          <div className="md:col-span-4"><label className="label">Comments</label><input className="input" value={h.comments} disabled={readOnly} onChange={(e) => set("comments", e.target.value)} /></div>
        )}
        {kind === "CASH_INV" && (
          <div className="md:col-span-4">
            <button type="button" className="text-xs font-semibold text-primary" onClick={() => setShowPay(!showPay)}>{showPay ? "▾" : "▸"} More Invoice Header Details</button>
            {showPay && (
              <div className="mt-2 grid gap-4 md:grid-cols-4">
                <div><label className="label">Payment method</label>
                  <select className="input" value={h.method} disabled={readOnly} onChange={(e) => set("method", e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select>
                </div>
                <div><label className="label">Tendered</label>
                  <input type="number" step="0.01" min="0" className="input" value={h.tendered ?? ""} disabled={readOnly}
                    onChange={(e) => set("tendered", e.target.value === "" ? null : Number(e.target.value))} />
                </div>
                <div><label className="label">Change</label><input className="input" readOnly value={money(Math.max(0, (h.tendered ?? 0) - totals.total))} /></div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Item entry */}
      {!readOnly && (
        <div className="card card-pad space-y-3">
          <div className="grid items-end gap-3 md:grid-cols-[2fr_repeat(7,minmax(0,1fr))_auto]">
            <div>
              <label className="label">Item</label>
              {entry ? (
                <div className="input flex items-center justify-between">
                  <span className="truncate"><b className="font-mono">{entry.item.code}</b> {entry.item.name}</span>
                  <button type="button" className="text-muted" onClick={() => setEntry(null)}>✕</button>
                </div>
              ) : <ItemPicker onPick={pickItem} />}
              {entry && <p className="mt-1 text-xs text-muted">Pkz {entry.item.packSize} · Stock {wp(entry.item.stock, entry.item.packSize)} · Min {money(entry.item.minPrice)} · WSale {money(entry.item.wholesalePrice)}</p>}
            </div>
            <NumIn label="Qty" v={entry?.qty} on={(v) => entry && setEntry({ ...entry, qty: v })} />
            <NumIn label="Bns" v={entry?.bonus} on={(v) => entry && setEntry({ ...entry, bonus: v })} />
            <div><label className="label">P/W</label>
              <select className="input" value={entry?.pw ?? "W"} disabled={!entry || kind !== "QUOTE"} onChange={(e) => {
                if (!entry) return;
                const pw = e.target.value as "W" | "P";
                setEntry({ ...entry, pw, price: priceFor(entry.item, pw) });
              }}><option>W</option><option>P</option></select>
            </div>
            <NumIn label="Price" v={entry?.price} on={(v) => entry && setEntry({ ...entry, price: v })} />
            <NumIn label="Disc%" v={entry?.discPct} on={(v) => entry && setEntry({ ...entry, discPct: v })} />
            <NumIn label="VAT%" v={entry?.vatPct} on={(v) => entry && setEntry({ ...entry, vatPct: v })} />
            <div><label className="label">Nett</label><input className="input" readOnly value={entry ? money(lineMath(entry.price, entry.qty, entry.discPct, entry.vatPct).total) : ""} /></div>
            <button type="button" className="btn btn-teal" onClick={addLine}>Add</button>
          </div>
          {entry && entry.item.avgCost + entry.item.lastCost > 0 && (
            <p className="text-xs text-muted">Mrgn {money((entry.price - (entry.item.avgCost || entry.item.lastCost) * pcsPer(entry.pw, entry.item.packSize)) * entry.qty)}</p>
          )}
        </div>
      )}

      {/* Lines */}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>ItemCode</th><th>Name</th>{kind !== "QUOTE" && <th>Batch / Expiry</th>}<th className="num">Pkz</th>
              <th className="num">Qty</th>{kind !== "QUOTE" && !readOnly && <th className="num">Avail</th>}<th className="num">Bonus</th><th>P/W</th>
              <th className="num">Price</th><th className="num">Disc%</th><th className="num">VAT%</th><th className="num">Total</th><th />
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={13} className="py-8 text-center text-muted">No items yet. Search for an item above and press Add.</td></tr>}
            {lines.map((l, i) => {
              const m = lineMath(l.price, l.qty, l.discPct, l.vatPct);
              const below = isBelowMin(l, { minPrice: l.minPrice, packSize: l.packSize });
              const short = !readOnly && kind !== "QUOTE" && l.qty + l.bonus > avail[i] + 1e-9;
              return (
                <tr key={l.key}>
                  <td className="font-mono text-xs">{l.code}</td>
                  <td>
                    {l.name}
                    {l.rx && <div className="text-xs text-muted">Rx: {l.rx}</div>}
                  </td>
                  {kind !== "QUOTE" && (
                    <td className="text-xs">
                      {l.batch || l.expiry ? <>{l.batch || "(no batch)"} · {expiryText(l.expiry) || "no expiry"}</>
                        : short ? <span className="text-danger">{avail[i] <= 0 ? "No stock" : `Short by ${num(l.qty + l.bonus - avail[i])}`}</span>
                        : <span className="text-muted">FIFO on post</span>}
                    </td>
                  )}
                  <td className="num">{l.packSize}</td>
                  <td className="num">
                    {readOnly ? num(l.qty) : <input type="number" min="0" step="any" className="input input-sm w-20 text-right" value={l.qty} onChange={(e) => updLine(l.key, { qty: Number(e.target.value) })} />}
                    {l.requested != null && l.requested !== l.qty && <div className="text-xs text-muted">ordered {num(l.requested)}</div>}
                  </td>
                  {kind !== "QUOTE" && !readOnly && <td className="num text-xs">{num(Math.max(0, avail[i]))}</td>}
                  <td className="num">{readOnly ? num(l.bonus) : <input type="number" min="0" step="any" className="input input-sm w-16 text-right" value={l.bonus} onChange={(e) => updLine(l.key, { bonus: Number(e.target.value) })} />}</td>
                  <td>{l.pw}</td>
                  <td className="num">
                    {readOnly ? money(l.price) : <input type="number" min="0" step="0.01" className={`input input-sm w-24 text-right ${below ? "border-danger text-danger" : ""}`} value={l.price} onChange={(e) => updLine(l.key, { price: Number(e.target.value) })} />}
                    {below && <div className="text-xs text-danger">below min</div>}
                  </td>
                  <td className="num">{readOnly ? num(l.discPct, 2) : <input type="number" min="0" max="100" step="0.01" className="input input-sm w-16 text-right" value={l.discPct} onChange={(e) => updLine(l.key, { discPct: Number(e.target.value) })} />}</td>
                  <td className="num">{readOnly ? num(l.vatPct, 2) : <input type="number" min="0" max="100" step="0.01" className="input input-sm w-16 text-right" value={l.vatPct} onChange={(e) => updLine(l.key, { vatPct: Number(e.target.value) })} />}</td>
                  <td className="num font-semibold">{money(m.total)}</td>
                  <td className="whitespace-nowrap">
                    <button type="button" className="btn btn-ghost btn-sm" title="Last customer prices" onClick={() => showHistory(l)}>⟲</button>
                    {kind !== "QUOTE" && !readOnly && <button type="button" className="btn btn-ghost btn-sm" title="Prescription label" onClick={() => setRxFor(l.key)}>Rx</button>}
                    {!readOnly && <button type="button" className="btn btn-ghost btn-sm text-danger" title="Delete line" onClick={async () => {
                      if (await confirm("Are you sure you want to delete this line? This action cannot be undone.")) setLines((ls) => ls.filter((x) => x.key !== l.key));
                    }}>✕</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="grid gap-4 md:grid-cols-[1fr_22rem]">
        <div className="text-xs text-muted">
          {lines.length} line(s) · Created by {props.createdBy}
          {belowMin && <p className="mt-2 text-danger">Some lines are below the minimum price. Posting needs the &quot;Sell below minimum price&quot; permission and your own password.</p>}
          {kind !== "QUOTE" && totals.cost > 0 && (
            <p className="mt-2">Sales Profit: {money(totals.net - totals.cost)} ({totals.net ? ((totals.net - totals.cost) / totals.net * 100).toFixed(1) : "0.0"}% margin){lines.some((l) => !l.cost) && " · Some items have no cost price set in Inventory, so profit may be overstated."}</p>
          )}
        </div>
        <div className="card card-pad space-y-1 text-sm">
          <Row k="Exclusive" v={money(totals.base)} />
          <Row k="Discount" v={money(totals.disc)} />
          <Row k="Nett" v={money(totals.net)} />
          <Row k="Tax Amount" v={money(totals.vat)} />
          <div className="mt-2 flex justify-between border-t border-line pt-2 text-lg font-bold"><span>Total</span><span className="tabular-nums">KSh {money(totals.total)}</span></div>
        </div>
      </div>

      {history && (
        <Modal title={`Last Customer · ${history.name}`} wide onClose={() => setHistory(null)}>
          <table className="tbl text-xs">
            <thead><tr><th>Code</th><th>Name</th><th>Date</th><th>Inv Num</th><th className="num">Qty</th><th>Pkg</th><th className="num">Price</th><th className="num">Bonus</th><th className="num">Disc</th></tr></thead>
            <tbody>
              {history.rows.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-muted">No posted sales of this item yet.</td></tr>}
              {history.rows.map((r, i) => <tr key={i}><td>{r.code}</td><td>{r.name}</td><td>{dmy(r.date)}</td><td>{r.no}</td><td className="num">{num(r.qty)}</td><td>{r.pw}</td><td className="num">{money(r.price)}</td><td className="num">{num(r.bonus)}</td><td className="num">{num(r.disc, 2)}</td></tr>)}
            </tbody>
          </table>
        </Modal>
      )}
      {rxFor && (
        <RxModal value={lines.find((l) => l.key === rxFor)?.rx ?? ""} onClose={() => setRxFor(null)} onSave={(rx) => { updLine(rxFor, { rx }); setRxFor(null); }} />
      )}
      {quotePick && (kind === "CASH_INV" || kind === "SALES_INV") && <QuotePicker kind={kind} route={conf.route} onClose={() => setQuotePick(false)} />}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-muted">{k}</span><span className="tabular-nums">{v}</span></div>;
}

function NumIn({ label, v, on }: { label: string; v: number | undefined; on: (v: number) => void }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input type="number" step="any" min="0" className="input" value={v ?? ""} disabled={v === undefined} onChange={(e) => on(Number(e.target.value))} />
    </div>
  );
}

function RxModal({ value, onClose, onSave }: { value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <Modal title="Prescription Label Details" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onSave(v)}>Save</button></>}>
      <label className="label">Directions</label>
      <textarea className="input min-h-24" maxLength={200} value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Take 2 tablets three times a day after meals" />
    </Modal>
  );
}

function QuotePicker({ kind, route, onClose }: { kind: "CASH_INV" | "SALES_INV"; route: string; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listPendingQuotes>> | null>(null);
  const load = async (text: string) => setRows(await listPendingQuotes(kind, { q: text }));
  useEffect(() => { listPendingQuotes(kind, { q: "" }).then(setRows); }, [kind]);
  return (
    <Modal title="Pending Quotations" wide onClose={onClose}>
      <input className="input mb-3" placeholder="Search number, customer, reference or order no." value={q} onChange={(e) => { setQ(e.target.value); load(e.target.value); }} autoFocus />
      <table className="tbl text-sm">
        <thead><tr><th>No</th><th>Date</th><th>Customer</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows?.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted">No quotations for {kind === "CASH_INV" ? "cash" : "credit"} customers match.</td></tr>}
          {rows?.map((r) => (
            <tr key={r.id}>
              <td className="font-mono">{r.no}</td><td>{dmy(r.date)}</td><td>{r.customerName}</td><td className="num">{money(r.amount)}</td>
              <td><StatusBadge status={r.status} /></td>
              <td><button className="btn btn-primary btn-sm" onClick={() => { onClose(); router.push(`${route}/new?from=${r.id}`); }}>Select</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
