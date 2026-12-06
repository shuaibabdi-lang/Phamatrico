"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { Modal } from "@/components/dialogs";
import { StatusBadge } from "@/components/ui";
import { dmy, expiryText, firstOfMonth, lineMath, money, num, pcsPer, round2, round4, today } from "@/lib/format";
import { MODULES, type DocPayload } from "@/lib/sales-core";
import { deleteSalesDocs, listSourceInvoices, postSalesDoc, saveSalesDoc, sourceInvoiceLines, type SourceDoc } from "./actions";
import type { EditorLine, EditorProps } from "./load";

type SrcLine = Awaited<ReturnType<typeof sourceInvoiceLines>>[number];

/** Credit notes (stock back in, balance down) and delivery notes (no stock or ledger effect). */
export function NoteEditor(props: EditorProps) {
  const kind = props.kind as "CREDIT_NOTE" | "DELIVERY_NOTE";
  const isCN = kind === "CREDIT_NOTE";
  const conf = MODULES[kind];
  const router = useRouter();
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const readOnly = props.status === "POSTED";
  const [h, setH] = useState(props.header);
  const [customer, setCustomer] = useState(props.customer);
  const [lines, setLines] = useState<EditorLine[]>(props.lines);
  const [picking, setPicking] = useState(false);
  const set = <K extends keyof typeof h>(k: K, v: (typeof h)[K]) => setH((x) => ({ ...x, [k]: v }));

  const totals = useMemo(() => {
    let net = 0, vat = 0;
    for (const l of lines) { const m = lineMath(l.price, l.qty, l.discPct, l.vatPct); net += m.net; vat += m.vat; }
    return { net: round2(net), vat: round2(vat), total: round2(net + vat) };
  }, [lines]);

  const payload = (): DocPayload => ({
    date: h.date, customerId: customer?.id ?? null, customerName: customer?.name ?? "", salesRep: h.salesRep, reference: h.reference,
    orderNo: "", payTerm: h.payTerm, pricing: "WHOLESALE", cuNo: h.cuNo, method: "Cash", tendered: null, expiry: null,
    comments: h.comments, reason: h.reason, deliveredBy: h.deliveredBy, sourceDocId: h.sourceDocId,
    lines: lines.map((l) => ({ itemId: l.itemId, pw: l.pw, qty: l.qty, bonus: l.bonus, price: l.price, discPct: l.discPct, vatPct: l.vatPct, sourceLineId: l.sourceLineId, batch: l.batch, expiry: l.expiry })),
  });

  const save = async () => {
    const r = await call(() => saveSalesDoc(kind, props.id, payload()));
    if (r.ok && r.data && !props.id) router.replace(`${conf.route}/${r.data.id}`);
    return r;
  };
  const doPost = async () => {
    if (!lines.length) return setFlash({ kind: "error", text: "Add at least one line before posting." });
    const s = await save();
    if (!s.ok || !s.data) return;
    const { id, no } = s.data;
    const r = await post(`post ${conf.single} ${no}`, (cred) => postSalesDoc(kind, id, cred));
    if (r?.ok && (await confirm("Print this document now, or cancel to close.", { title: `${conf.title} ${no} posted`, ok: "Print" }))) {
      window.open(`/print/sales/doc/${id}`, "_blank");
    }
  };
  const doDelete = async () => {
    if (!props.id) return;
    if (!(await confirm(`Delete draft ${props.no}? This cannot be undone.`))) return;
    const r = await call(() => deleteSalesDocs(kind, [props.id!]));
    if (r.ok) router.push(conf.route);
  };

  const addFrom = (doc: SourceDoc, src: SrcLine, qty: number, pw: "W" | "P") => {
    if (customer && doc.customerId !== customer.id) return "This document belongs to another customer.";
    if (!(qty > 0)) return `Enter the quantity to return for ${src.code}.`;
    const per = pcsPer(pw, src.packSize);
    const inDraft = lines.filter((l) => l.sourceLineId === src.id).reduce((s, l) => s + (l.qty + l.bonus) * pcsPer(l.pw, l.packSize), 0);
    const open = round4(src.openPieces - inDraft);
    if (qty * per > open + 1e-9) return `Only ${num(open / per)} ${pw} of ${src.code} is open${isCN ? " for return" : " for delivery"}.`;
    // Price is per line unit: convert from the source unit.
    const srcPer = pcsPer(src.pw, src.packSize);
    const price = round4((src.price / srcPer) * per);
    if (!customer && doc.customerId) {
      setCustomer({ id: doc.customerId, code: "", name: doc.customerName, pin: "", creditLimit: 0, balance: 0, payTerm: "", registered: true, customerType: "" });
      set("salesRep", doc.salesRep);
      set("reference", doc.no);
      set("sourceDocId", kind === "DELIVERY_NOTE" ? doc.id : null);
    }
    setLines((ls) => [...ls, {
      key: crypto.randomUUID(), itemId: src.itemId, code: src.code, name: src.name, packSize: src.packSize, pw, qty, bonus: 0,
      price, discPct: src.discPct, vatPct: src.vatPct, requested: null, rx: "", sourceLineId: src.id, batch: src.batch, expiry: src.expiry,
      minPrice: 0, stock: 0, cost: 0, sourceNo: src.docNo,
    }]);
    setFlash({ kind: "ok", text: `Added ${num(qty)} ${pw} of ${src.code} from ${doc.no}.` });
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={conf.route} className="btn btn-sm">‹ {conf.listTitle}</Link>
          <h1 className="h1">{conf.title} {props.id ? props.no : "(assigned on save)"}</h1>
          <StatusBadge status={props.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          {!readOnly && <button className="btn" onClick={() => setPicking(true)}>{isCN ? "Add from Sales Documents" : "Add from Invoice"}</button>}
          {!readOnly && props.id && <button className="btn btn-danger" onClick={doDelete} disabled={pending}>Delete</button>}
          {props.id && (readOnly || !isCN) && <button className="btn" onClick={() => window.open(`/print/sales/doc/${props.id}`, "_blank")}>Print</button>}
          {!readOnly && <button className="btn" onClick={save} disabled={pending}>Save</button>}
          {!readOnly && <button className="btn btn-primary" onClick={doPost} disabled={pending}>Post</button>}
        </div>
      </div>
      {readOnly && <p className="msg-info">Posted by {props.postedBy}{props.time ? ` at ${props.time}` : ""}. Posted documents are locked.</p>}
      <FlashMessage flash={flash} />

      <div className="card card-pad grid gap-4 md:grid-cols-4">
        <div className="md:col-span-2">
          <label className="label">Customer</label>
          <input className="input" readOnly value={customer ? `${customer.code ? customer.code + " " : ""}${customer.name}` : "Picked from the first source invoice"} />
          {customer && customer.code && <p className="mt-1 text-xs text-muted">Credit limit: {customer.creditLimit ? money(customer.creditLimit) : "not set"} · Balance: {money(customer.balance)}</p>}
        </div>
        <div><label className="label">Date</label><input type="date" className="input" value={h.date} disabled={readOnly} onChange={(e) => set("date", e.target.value)} /></div>
        <div><label className="label">Invoice No</label><input className="input" readOnly value={[...new Set(lines.map((l) => l.sourceNo).filter(Boolean))].join(", ")} /></div>
        {isCN ? (
          <>
            <div className="md:col-span-3"><label className="label">Reason (printed as special instructions)</label><input className="input" value={h.reason} disabled={readOnly} onChange={(e) => set("reason", e.target.value)} /></div>
            <div><label className="label">CU Invoice No</label><input className="input" value={h.cuNo} disabled={readOnly} onChange={(e) => set("cuNo", e.target.value)} /></div>
          </>
        ) : (
          <>
            <div><label className="label">Delivered by</label><input className="input" value={h.deliveredBy} disabled={readOnly} onChange={(e) => set("deliveredBy", e.target.value)} /></div>
            <div className="md:col-span-3"><label className="label">Notes (vehicle, route, instructions)</label><input className="input" value={h.comments} disabled={readOnly} onChange={(e) => set("comments", e.target.value)} /></div>
          </>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Source</th><th>ItemCode</th><th>Name</th><th>Batch / Expiry</th><th>P/W</th><th className="num">Qty</th>
            {isCN && <><th className="num">Price</th><th className="num">Disc%</th><th className="num">VAT%</th><th className="num">Total</th></>}<th /></tr></thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={11} className="py-8 text-center text-muted">No lines yet. Use “{isCN ? "Add from Sales Documents" : "Add from Invoice"}” to pick lines from a posted invoice.</td></tr>}
            {lines.map((l) => (
              <tr key={l.key}>
                <td className="font-mono text-xs">{l.sourceNo}</td><td className="font-mono text-xs">{l.code}</td><td>{l.name}</td>
                <td className="text-xs">{l.batch || "(no batch)"} · {expiryText(l.expiry) || "no expiry"}</td><td>{l.pw}</td>
                <td className="num">{readOnly ? num(l.qty) : (
                  <input type="number" min="0" step="any" className="input input-sm w-20 text-right" value={l.qty}
                    onChange={(e) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, qty: Number(e.target.value) } : x)))} />
                )}</td>
                {isCN && <><td className="num">{money(l.price)}</td><td className="num">{num(l.discPct, 2)}</td><td className="num">{num(l.vatPct, 2)}</td><td className="num font-semibold">{money(lineMath(l.price, l.qty, l.discPct, l.vatPct).total)}</td></>}
                <td>{!readOnly && <button className="btn btn-ghost btn-sm text-danger" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isCN && (
        <div className="ml-auto max-w-sm card card-pad space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-muted">Exclusive</span><span>{money(totals.net)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Tax Amount</span><span>{money(totals.vat)}</span></div>
          <div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><span>Total</span><span>KSh {money(totals.total)}</span></div>
        </div>
      )}
      {picking && <SourcePicker kind={kind} customerId={customer?.id ?? null} excludeDocId={props.id} onClose={() => setPicking(false)} onAdd={addFrom} />}
    </div>
  );
}

function SourcePicker({ kind, customerId, excludeDocId, onClose, onAdd }: {
  kind: "CREDIT_NOTE" | "DELIVERY_NOTE"; customerId: string | null; excludeDocId: string | null; onClose: () => void;
  onAdd: (doc: SourceDoc, line: SrcLine, qty: number, pw: "W" | "P") => string | null;
}) {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [q, setQ] = useState("");
  const [docs, setDocs] = useState<SourceDoc[]>([]);
  const [doc, setDoc] = useState<SourceDoc | null>(null);
  const [lines, setLines] = useState<SrcLine[]>([]);
  const [entry, setEntry] = useState<Record<string, { qty: string; pw: "W" | "P" }>>({});
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => listSourceInvoices(kind, { customerId, from, to, q }).then(setDocs), 200);
    return () => clearTimeout(t);
  }, [kind, customerId, from, to, q]);
  const open = async (d: SourceDoc) => { setDoc(d); setErr(null); setLines(await sourceInvoiceLines(kind, d.id, excludeDocId)); };
  return (
    <Modal title="Sales Documents" wide="xl" onClose={onClose}>
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <div>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
            <input className="input col-span-2" placeholder="Search document or customer" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-96 overflow-y-auto rounded-lg border border-line">
            <table className="tbl text-xs">
              <thead><tr><th>No</th><th>Date</th><th>Type</th><th>Customer</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {docs.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted">No posted invoices in this period.</td></tr>}
                {docs.map((d) => (
                  <tr key={d.id} onClick={() => open(d)} className={`cursor-pointer ${doc?.id === d.id ? "bg-primary/10" : ""}`}>
                    <td className="font-mono">{d.no}</td><td>{dmy(d.date)}</td><td>{d.kind === "CASH_INV" ? "Cash" : "Sales"}</td><td>{d.customerName}</td><td className="num">{money(d.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          {!doc ? <p className="py-10 text-center text-muted">Choose a document on the left.</p> : (
            <>
              <p className="mb-2 text-sm"><b>{doc.no}</b> · {doc.customerName}</p>
              {err && <p className="msg-error mb-2">{err}</p>}
              <div className="max-h-96 overflow-y-auto rounded-lg border border-line">
                <table className="tbl text-xs">
                  <thead><tr><th>Code</th><th>Description</th><th>Batch</th><th className="num">On doc</th><th className="num">Open</th><th>Qty</th><th>PW</th><th /></tr></thead>
                  <tbody>
                    {lines.map((l) => {
                      const e = entry[l.id] ?? { qty: "", pw: l.pw };
                      const per = pcsPer(e.pw, l.packSize);
                      return (
                        <tr key={l.id}>
                          <td className="font-mono">{l.code}</td><td>{l.name}</td><td>{l.batch || "(none)"} {expiryText(l.expiry)}</td>
                          <td className="num">{num(l.totalPieces / pcsPer(l.pw, l.packSize))} {l.pw}</td>
                          <td className="num">{num(l.openPieces / per)} {e.pw}</td>
                          <td><input className="input input-sm w-16" type="number" min="0" step="any" value={e.qty} onChange={(ev) => setEntry({ ...entry, [l.id]: { ...e, qty: ev.target.value } })} /></td>
                          <td>
                            <select className="input input-sm w-14" value={e.pw} disabled={kind === "DELIVERY_NOTE"} onChange={(ev) => setEntry({ ...entry, [l.id]: { ...e, pw: ev.target.value as "W" | "P" } })}>
                              <option>W</option><option>P</option>
                            </select>
                          </td>
                          <td>{l.openPieces <= 0 ? <span className="text-muted">Nothing open</span> : (
                            <button className="btn btn-primary btn-sm" onClick={() => {
                              const msg = onAdd(doc, l, Number(e.qty), e.pw);
                              setErr(msg);
                              if (!msg) setEntry({ ...entry, [l.id]: { qty: "", pw: e.pw } });
                            }}>Select</button>
                          )}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
