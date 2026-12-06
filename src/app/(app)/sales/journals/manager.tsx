"use client";

import { useState } from "react";
import { Modal } from "@/components/dialogs";
import { PartyPicker } from "@/components/pickers";
import { Field, StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { dmy, money, today } from "@/lib/format";
import { deleteCustomerJournals, postCustomerJournal, saveCustomerJournal, type CustomerJournalInput } from "./actions";

type Row = { id: string; no: string; date: string; customerId: string; customerName: string; type: "DEBIT" | "CREDIT"; amount: number; reference: string; reason: string; status: string; createdByName: string; postedByName: string };

export function JournalManager({ rows }: { rows: Row[] }) {
  const [edit, setEdit] = useState<(CustomerJournalInput & { customerName: string; no?: string }) | null>(null);
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const totals = rows.reduce((t, r) => ({ dr: t.dr + (r.type === "DEBIT" ? r.amount : 0), cr: t.cr + (r.type === "CREDIT" ? r.amount : 0) }), { dr: 0, cr: 0 });
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button className="btn btn-primary" onClick={() => setEdit({ date: today(), customerId: "", customerName: "", type: "DEBIT", amount: "", reference: "", reason: "" })}>+ New</button>
      </div>
      <FlashMessage flash={flash} />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Entry No</th><th>Date</th><th>Customer</th><th>Description</th><th>Reference</th><th className="num">Debit</th><th className="num">Credit</th><th>Status</th><th>DoneBy</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-muted">No records to display</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono">{r.status === "POSTED" ? r.no : <button className="link" onClick={() => setEdit({ ...r, amount: String(r.amount) })}>{r.no}</button>}</td>
                <td>{dmy(r.date)}</td><td>{r.customerName}</td><td>{r.reason}</td><td>{r.reference}</td>
                <td className="num">{r.type === "DEBIT" ? money(r.amount) : ""}</td><td className="num">{r.type === "CREDIT" ? money(r.amount) : ""}</td>
                <td><StatusBadge status={r.status} /></td><td>{r.postedByName || r.createdByName}</td>
                <td className="whitespace-nowrap">{r.status !== "POSTED" && <>
                  <button className="btn btn-sm" disabled={pending} onClick={() => post(`post customer journal ${r.no}`, (c) => postCustomerJournal(r.id, c))}>Post</button>{" "}
                  <button className="btn btn-sm btn-danger" disabled={pending} onClick={async () => {
                    if (await confirm(`Are you sure you want to delete journal ${r.no}? This action cannot be undone.`)) await call(() => deleteCustomerJournals([r.id]));
                  }}>Delete</button>
                </>}{r.status === "POSTED" && <span className="text-xs text-muted">Locked</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="font-semibold"><td colSpan={5} className="px-3 py-2">Total</td><td className="num px-3">{money(totals.dr)}</td><td className="num px-3">{money(totals.cr)}</td><td colSpan={3} /></tr></tfoot>
        </table>
      </div>
      {edit && (
        <Modal title={edit.id ? `Edit journal ${edit.no}` : "New customer journal"} onClose={() => setEdit(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); call(() => saveCustomerJournal(edit), (r) => { setEdit(null); setFlash({ kind: "ok", text: r.message ?? "" }); }); }}>
            <Field label="Date"><input type="date" className="input" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
            <Field label="Customer"><PartyPicker kind="customer" value={edit.customerName} includeBlocked onPick={(p) => setEdit({ ...edit, customerId: p.id, customerName: p.name })} /></Field>
            <Field label="Type">
              <select className="input" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as "DEBIT" | "CREDIT" })}>
                <option value="DEBIT">Debit (increases what the customer owes)</option><option value="CREDIT">Credit (reduces what the customer owes)</option>
              </select>
            </Field>
            <Field label="Amount"><input className="input" inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></Field>
            <Field label="Reference"><input className="input" value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} /></Field>
            <Field label="Description / reason"><input className="input" value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} /></Field>
            <FlashMessage flash={flash} />
            <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" disabled={pending}>Save</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
