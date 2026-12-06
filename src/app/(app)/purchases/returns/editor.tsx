"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PartyPicker } from "@/components/pickers";
import { Field, StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { docTotals, dmy, expiryText, lineMath, money, num, round4 } from "@/lib/format";
import type { ReturnableLine } from "@/lib/purchases-posting";
import { deleteGoodsReturned, loadReturnable, postGoodsReturned, saveGoodsReturned } from "./actions";

type Line = { sourceLineId: string; code: string; name: string; batch: string; expiry: string; qty: number; price: number; discPct: number; vatPct: number; src: string };
type Header = { id?: string; no?: string; status?: string; createdByName?: string; date: string; supplierId: string; supplierName: string; reason: string; cuNo: string };

const k = (l: { sourceLineId: string; batch: string; expiry: string }) => `${l.sourceLineId}|${l.batch}|${l.expiry}`;

export function ReturnEditor({ doc, lines: initial }: { doc: Header; lines: Line[] }) {
  const router = useRouter();
  const [h, setH] = useState(doc);
  const [lines, setLines] = useState(initial);
  const [src, setSrc] = useState<ReturnableLine[]>([]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const posted = h.status === "POSTED";
  const t = docTotals(lines);

  useEffect(() => {
    if (h.supplierId && !posted) loadReturnable(h.supplierId).then(setSrc);
  }, [h.supplierId, posted]);

  const used = (key: string) => lines.filter((l) => k(l) === key).reduce((s, l) => s + l.qty, 0);

  const add = (s: ReturnableLine, b: ReturnableLine["batches"][number]) => {
    const key = k({ sourceLineId: s.sourceLineId, batch: b.batch, expiry: b.expiry });
    const q = Number(qty[key]);
    if (!(q > 0)) return setFlash({ kind: "error", text: `Enter the quantity to return for ${s.code}.` });
    const room = round4(b.open - used(key));
    if (q > room + 1e-9) return setFlash({ kind: "error", text: `Only ${num(Math.max(0, room))} of ${s.code} is open for return.` });
    setLines([...lines, { sourceLineId: s.sourceLineId, code: s.code, name: s.name, batch: b.batch, expiry: b.expiry, qty: round4(q), price: s.pricePerPiece, discPct: s.discPct, vatPct: s.vatPct, src: s.invoiceNo }]);
    setQty({ ...qty, [key]: "" });
    setDirty(true);
    setFlash({ kind: "ok", text: `Added ${num(q)} of ${s.code} from ${s.invoiceNo}.` });
  };

  const save = async () => {
    const r = await call(() => saveGoodsReturned({ id: h.id, date: h.date, supplierId: h.supplierId, reason: h.reason, cuNo: h.cuNo, lines }));
    if (r.ok && r.data) {
      setDirty(false);
      if (!h.id) router.replace(`/purchases/returns/${r.data.id}`);
      setH((x) => ({ ...x, id: r.data!.id, no: r.data!.no }));
      return r.data.id;
    }
    return null;
  };
  const doPost = async () => {
    if (!lines.length) return setFlash({ kind: "error", text: "Add at least one line before posting." });
    const id = !h.id || dirty ? await save() : h.id;
    if (!id) return;
    await post(`post goods returned ${h.no ?? ""}`.trim(), (cred) => postGoodsReturned(id, cred), () => setH((x) => ({ ...x, status: "POSTED" })));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1">Goods Returned No: {h.no ?? "Assigned on save"} <span className="text-sm font-normal text-muted">| MAIN</span></h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted"><StatusBadge status={h.status ?? "DRAFT"} /> User: {h.createdByName ?? "you"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/purchases/returns" className="btn">Close</Link>
          {posted && h.id && <a className="btn" href={`/print/purchases/returns/${h.id}`} target="_blank">Print</a>}
          {!posted && h.id && <button className="btn btn-danger" disabled={pending} onClick={async () => {
            if (await confirm(`Delete draft ${h.no}? This cannot be undone.`)) { const r = await call(() => deleteGoodsReturned([h.id!])); if (r.ok) router.push("/purchases/returns"); }
          }}>Delete</button>}
          {!posted && <button className="btn" disabled={pending} onClick={save}>Save</button>}
          {!posted && <button className="btn btn-primary" disabled={pending} onClick={doPost}>Post</button>}
        </div>
      </div>
      <FlashMessage flash={flash} />

      <div className="card card-pad grid gap-3 md:grid-cols-4">
        <Field label="Date"><input type="date" className="input" value={h.date} disabled={posted} onChange={(e) => { setH({ ...h, date: e.target.value }); setDirty(true); }} /></Field>
        <Field label="Supplier" className="md:col-span-2">
          <PartyPicker kind="supplier" value={h.supplierName} includeBlocked disabled={posted || lines.length > 0}
            onPick={(p) => { setH({ ...h, supplierId: p.id, supplierName: p.name }); setDirty(true); }} />
        </Field>
        <Field label="CU invoice no."><input className="input" value={h.cuNo} disabled={posted} onChange={(e) => { setH({ ...h, cuNo: e.target.value }); setDirty(true); }} /></Field>
        <Field label="Reason (special instructions)" className="md:col-span-4">
          <textarea className="input" rows={2} value={h.reason} disabled={posted} onChange={(e) => { setH({ ...h, reason: e.target.value }); setDirty(true); }} />
        </Field>
      </div>

      {!posted && h.supplierId && (
        <div className="card overflow-x-auto">
          <div className="border-b border-line px-4 py-3"><h2 className="h2">Posted supplier invoices of {h.supplierName}</h2>
            <p className="text-xs text-muted">Quantities are in pieces. Open = received in that batch, less what was already returned, and no more than what is still on the shelf.</p></div>
          <table className="tbl">
            <thead><tr><th>Invoice</th><th>Date</th><th>Item</th><th>Batch</th><th>Expiry</th><th className="num">Received</th><th className="num">Open</th><th className="num">Price/pc</th><th>Return qty</th><th /></tr></thead>
            <tbody>
              {src.length === 0 && <tr><td colSpan={10} className="py-6 text-center text-muted">No posted supplier invoices for this supplier.</td></tr>}
              {src.flatMap((s) => s.batches.map((b) => {
                const key = k({ sourceLineId: s.sourceLineId, batch: b.batch, expiry: b.expiry });
                const open = round4(b.open - used(key));
                return (
                  <tr key={key}>
                    <td className="font-mono">{s.invoiceNo}</td><td>{dmy(s.invoiceDate)}</td><td>{s.code} · {s.name}</td>
                    <td>{b.batch}</td><td>{expiryText(b.expiry.slice(0, 7))}</td><td className="num">{num(b.received)}</td>
                    <td className="num">{num(Math.max(0, open))}</td><td className="num">{money(s.pricePerPiece)}</td>
                    <td>{open > 0 ? <input className="input input-sm w-24" inputMode="decimal" value={qty[key] ?? ""} onChange={(e) => setQty({ ...qty, [key]: e.target.value })} aria-label="Return quantity" /> : <span className="text-xs text-muted">Nothing open</span>}</td>
                    <td>{open > 0 && <button className="btn btn-sm" onClick={() => add(s, b)}>Select</button>}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>ItemCode</th><th>Name</th><th>Batch</th><th className="num">Qty (pcs)</th><th className="num">Price</th><th className="num">Disc%</th><th className="num">VAT%</th><th className="num">Total</th><th /></tr></thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={9} className="py-8 text-center text-muted">No lines yet. Choose a supplier and select batches to return.</td></tr>}
            {lines.map((l, i) => (
              <tr key={i}>
                <td className="font-mono">{l.code}</td><td>{l.name}{l.src && <div className="text-xs text-muted">from {l.src}</div>}</td>
                <td>{l.batch}<div className="text-xs text-muted">Exp {expiryText(l.expiry.slice(0, 7))}</div></td>
                <td className="num">{num(l.qty)}</td><td className="num">{money(l.price)}</td><td className="num">{num(l.discPct, 2)}</td><td className="num">{num(l.vatPct, 2)}</td>
                <td className="num font-semibold">{money(lineMath(l.price, l.qty, l.discPct, l.vatPct).total)}</td>
                <td>{!posted && <button className="btn btn-ghost btn-sm text-danger" aria-label="Remove line" onClick={() => { setLines(lines.filter((_, j) => j !== i)); setDirty(true); }}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end gap-6 border-t border-line px-4 py-3 text-sm">
          <span>Sub total <b>{money(t.net)}</b></span><span>VAT <b>{money(t.vat)}</b></span><span className="text-base">Total <b>{money(t.total)}</b></span>
        </div>
      </div>
    </div>
  );
}
