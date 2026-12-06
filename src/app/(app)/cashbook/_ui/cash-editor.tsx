"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PartyPicker } from "@/components/pickers";
import { Field, StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { dmy, money, round2, today } from "@/lib/format";
import type { OpenInvoice } from "@/lib/balances";
import type { CashKind } from "@/lib/cashbook-posting";
import { deletePayments, deleteReceipts, loadOpenInvoices, postCash, saveCashTx, type CashInput } from "./actions";

export type Alloc = { docId: string; no: string; date: string; amount: number };
export type CashDoc = Omit<CashInput, "allocations"> & { no?: string; status?: string; createdByName?: string; postedByName?: string };

export function CashEditor({ doc, allocs: initial, cashbooks }: { doc: CashDoc; allocs: Alloc[]; cashbooks: { id: string; name: string }[] }) {
  const router = useRouter();
  const R = doc.kind === "RECEIPT";
  const kind: CashKind = doc.kind;
  const base = R ? "/cashbook/receipts" : "/cashbook/payments";
  const [h, setH] = useState(doc);
  const [allocs, setAllocs] = useState(initial);
  const [open, setOpen] = useState<OpenInvoice[]>([]);
  const [pick, setPick] = useState<{ inv: OpenInvoice; amount: string } | null>(null);
  const [search, setSearch] = useState("");
  const [dirty, setDirty] = useState(false);
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const posted = h.status === "POSTED";
  const other = h.partyType === "Other";
  const allocated = round2(allocs.reduce((s, a) => s + a.amount, 0));
  const methods = R ? ["Cash", "Bank Transfer", "Cheque", "M-Pesa", "Other"] : ["Bank Transfer", "Cheque", "Cash", "M-Pesa", "Other"];

  useEffect(() => {
    if (!posted && !other && h.partyId) loadOpenInvoices(kind, h.partyId).then(setOpen);
  }, [kind, h.partyId, other, posted]);

  const set = (patch: Partial<CashDoc>) => { setH((x) => ({ ...x, ...patch })); setDirty(true); };
  const setAll = (next: Alloc[]) => {
    setAllocs(next); setDirty(true);
    if (next.length) setH((x) => ({ ...x, amount: String(round2(next.reduce((s, a) => s + a.amount, 0))) }));
  };
  const pendingFor = (id: string) => allocs.filter((a) => a.docId === id).reduce((s, a) => s + a.amount, 0);
  const remaining = (o: OpenInvoice) => round2(o.open - pendingFor(o.id));

  const update = () => {
    if (!pick) return;
    const amt = round2(Number(pick.amount.replaceAll(",", "")));
    const rem = remaining(pick.inv);
    if (!(amt > 0)) return setFlash({ kind: "error", text: `Enter the amount to allocate to ${pick.inv.no}.` });
    if (amt > rem + 0.001) return setFlash({ kind: "error", text: `The allocation to ${pick.inv.no} is more than its balance of ${money(rem)}.` });
    const existing = allocs.find((a) => a.docId === pick.inv.id);
    setAll(existing ? allocs.map((a) => (a.docId === pick.inv.id ? { ...a, amount: round2(a.amount + amt) } : a))
      : [...allocs, { docId: pick.inv.id, no: pick.inv.no, date: pick.inv.date, amount: amt }]);
    setPick(null); setFlash(null);
  };

  const auto = () => {
    const want = round2(Number(String(h.amount).replaceAll(",", "")));
    if (!(want > 0)) return setFlash({ kind: "error", text: `Enter the amount ${R ? "received" : "paid"} first, then press Allocations.` });
    if (!open.length) return setFlash({ kind: "error", text: "There are no open balances to allocate." });
    let left = want;
    const next: Alloc[] = [];
    for (const o of open) {
      if (left <= 0) break;
      const a = round2(Math.min(o.open, left));
      if (a > 0) { next.push({ docId: o.id, no: o.no, date: o.date, amount: a }); left = round2(left - a); }
    }
    setAll(next);
    const got = round2(next.reduce((s, a) => s + a.amount, 0));
    setFlash(got < want ? { kind: "info", text: `Only ${money(got)} of ${money(want)} could be allocated. The amount is now the allocated total.` } : { kind: "ok", text: `${money(got)} allocated, oldest invoice first.` });
  };

  const save = async () => {
    const r = await call(() => saveCashTx({ ...h, allocations: allocs.map((a) => ({ docId: a.docId, amount: a.amount })) }));
    if (r.ok && r.data) {
      setDirty(false);
      if (!h.id) router.replace(`${base}/${r.data.id}`);
      setH((x) => ({ ...x, id: r.data!.id, no: r.data!.no }));
      return r.data;
    }
    return null;
  };
  const doPost = async () => {
    let id = h.id, no = h.no;
    if (!id || dirty) { const s = await save(); if (!s) return; id = s.id; no = s.no; }
    await post(`${R ? "post customer receipt" : "post supplier payment"} ${no}`, (c) => postCash(kind, id!, c), () => setH((x) => ({ ...x, status: "POSTED" })));
  };

  const shown = open.filter((o) => remaining(o) > 0.004 && (!search || `${o.no} ${o.reference} ${o.date}`.toLowerCase().includes(search.toLowerCase())));
  const cheque = h.method === "Cheque";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1">{R ? "Customer Receipt" : "Supplier Payment"} No: {h.no ?? "0"} <span className="text-sm font-normal text-muted">| MAIN</span></h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted"><StatusBadge status={h.status ?? "DRAFT"} /> User: {h.postedByName || h.createdByName || "you"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={base} className="btn">Cancel</Link>
          {!posted && h.id && <button className="btn btn-danger" disabled={pending} onClick={async () => {
            if (await confirm(`Are you sure you want to delete 1 ${R ? "customer receipt" : "supplier payment"}? This action cannot be undone.`)) {
              const r = await call(() => (R ? deleteReceipts : deletePayments)([h.id!])); if (r.ok) router.push(base);
            }
          }}>Delete</button>}
          {!posted && <button className="btn" disabled={pending} onClick={save}>Update</button>}
          {!posted && <button className="btn btn-primary" disabled={pending} onClick={doPost}>Post</button>}
        </div>
      </div>
      <FlashMessage flash={flash} />

      <fieldset disabled={posted} className="card card-pad grid gap-3 md:grid-cols-4">
        <Field label="Date"><input type="date" className="input" value={cheque ? h.chequeDate : h.date} readOnly={cheque} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Cashbook"><select className="input" value={h.cashbookId} onChange={(e) => set({ cashbookId: e.target.value })}>
          <option value="">CashBook…</option>{cashbooks.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Acc Type"><select className="input" value={h.partyType} onChange={(e) => { set({ partyType: e.target.value as CashDoc["partyType"], partyId: "", accountCode: "", name: "" }); setAllocs([]); setOpen([]); setPick(null); }}>
          <option value={R ? "Customer" : "Supplier"}>{R ? "Customer" : "Supplier"}</option><option value="Other">Other</option></select></Field>
        <Field label={R ? "Paymode" : "Payment mode"}><select className="input" value={h.method} onChange={(e) => set({ method: e.target.value, chequeDate: e.target.value === "Cheque" ? (h.chequeDate || h.date || today()) : "" })}>
          {methods.map((m) => <option key={m}>{m}</option>)}</select></Field>
        {cheque && <Field label="Cheque date"><input type="date" className="input" value={h.chequeDate} onChange={(e) => set({ chequeDate: e.target.value })} /></Field>}
        {other ? (
          <>
            <Field label="Account ID"><input className="input" value={h.accountCode} onChange={(e) => set({ accountCode: e.target.value.toUpperCase() })} /></Field>
            <Field label="Name" className="md:col-span-2"><input className="input" value={h.name} onChange={(e) => set({ name: e.target.value.toUpperCase() })} /></Field>
          </>
        ) : (
          <Field label={R ? "Customer" : "Supplier"} className="md:col-span-2">
            <PartyPicker kind={R ? "customer" : "supplier"} value={h.name} disabled={posted}
              onPick={(p) => { set({ partyId: p.id, accountCode: p.code, name: p.name }); setAllocs([]); setPick(null); }} />
            {h.accountCode && <span className="text-xs text-muted">A/C {h.accountCode}</span>}
          </Field>
        )}
        <Field label={R ? "Amount received" : "Amount paid"}><input className="input" inputMode="decimal" value={h.amount} readOnly={allocs.length > 0}
          title={allocs.length ? "Locked to the allocation total. Remove the allocations to change it." : undefined} onChange={(e) => set({ amount: e.target.value })} /></Field>
        {!R && <Field label="Account no."><input className="input" placeholder="Bank account / cheque number" value={h.accountNo} onChange={(e) => set({ accountNo: e.target.value })} /></Field>}
        <Field label="Reference"><input className="input" value={h.reference} onChange={(e) => set({ reference: e.target.value })} /></Field>
        <Field label="Description" className="md:col-span-2"><input className="input" value={h.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <Field label="Comments (shown on the statement)" className="md:col-span-4"><textarea className="input" rows={2} value={h.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      </fieldset>

      {!other && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card overflow-x-auto">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <h2 className="h2 mr-auto">Allocations Balances</h2>
              {!posted && <input className="input input-sm w-48" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search open invoices" />}
              {!posted && <button className="btn btn-sm" disabled={!h.partyId} onClick={auto}>Allocations</button>}
            </div>
            {pick && !posted && (
              <div className="flex flex-wrap items-end gap-2 border-b border-line bg-primary/5 px-4 py-3 text-sm">
                <span>{dmy(pick.inv.date)} · Invoice <b className="font-mono">{pick.inv.no}</b> · balance {money(remaining(pick.inv))}</span>
                <input className="input input-sm w-32" inputMode="decimal" autoFocus value={pick.amount} onChange={(e) => setPick({ ...pick, amount: e.target.value })} aria-label="Allocation" />
                <button className="btn btn-sm btn-primary" onClick={update}>Update</button>
              </div>
            )}
            <table className="tbl">
              <thead><tr><th>Date</th><th>Doc Type</th><th>Doc Num</th><th>Doc Ref</th><th className="num">Amount</th><th className="num">Allocation</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {posted ? <tr><td colSpan={7} className="py-6 text-center text-muted">Posted: allocations are locked.</td></tr>
                  : !h.partyId ? <tr><td colSpan={7} className="py-6 text-center text-muted">Choose the {R ? "customer" : "supplier"} first.</td></tr>
                  : open.length === 0 ? <tr><td colSpan={7} className="py-6 text-center text-muted">NO BALANCES TO ALLOCATE</td></tr>
                  : shown.length === 0 ? <tr><td colSpan={7} className="py-6 text-center text-muted">{search ? "No balances match your search" : "All balances are allocated"}</td></tr>
                  : shown.map((o) => (
                    <tr key={o.id} className={`cursor-pointer ${pick?.inv.id === o.id ? "bg-primary/10" : ""}`}
                      onClick={() => setPick(pick?.inv.id === o.id ? null : { inv: o, amount: String(remaining(o)) })}>
                      <td>{dmy(o.date)}</td><td>Invoice</td><td className="font-mono">{o.no}</td><td>{o.reference}</td>
                      <td className="num">{money(o.amount)}</td><td className="num">{money(pendingFor(o.id))}</td><td className="num">{money(remaining(o))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="card overflow-x-auto">
            <div className="border-b border-line px-4 py-3"><h2 className="h2">Allocated Balances</h2></div>
            <table className="tbl">
              <thead><tr><th>Date</th><th>Doc Type</th><th>AllocateTo</th><th className="num">Allocation</th><th /></tr></thead>
              <tbody>
                {allocs.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted">Nothing allocated. The amount stays on account.</td></tr>}
                {allocs.map((a) => (
                  <tr key={a.docId}><td>{dmy(a.date)}</td><td>Invoice</td><td className="font-mono">{a.no}</td><td className="num">{money(a.amount)}</td>
                    <td>{!posted && <button className="btn btn-ghost btn-sm text-danger" aria-label="Remove allocation" onClick={() => setAll(allocs.filter((x) => x.docId !== a.docId))}>✕</button>}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-line px-4 py-3 text-right text-sm">Total Allocated Amount: <b>{money(allocated)}</b></div>
          </div>
        </div>
      )}
    </div>
  );
}
