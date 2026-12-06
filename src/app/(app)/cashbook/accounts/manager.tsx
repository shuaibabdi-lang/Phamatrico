"use client";

import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/dialogs";
import { Field } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { money } from "@/lib/format";
import { deleteCashbookAccount, saveCashbookAccount, type CashbookInput } from "./actions";

type Row = { id: string; name: string; accountNo: string; type: string; openingBalance: number; balance: number };
export const CASHBOOK_TYPES: Record<string, string> = { CASH: "Cash", BANK: "Bank", MOBILE_MONEY: "Mobile money (M-Pesa)" };

export function CashbookManager({ rows }: { rows: Row[] }) {
  const [edit, setEdit] = useState<CashbookInput | null>(null);
  const { pending, flash, setFlash, call, confirm } = useAction();
  const form = useAction();
  const total = rows.reduce((s, r) => s + r.balance, 0);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button className="btn btn-primary" onClick={() => setEdit({ name: "", accountNo: "", type: "BANK", openingBalance: "" })}>+ New</button>
        <span className="ml-auto text-sm text-muted">{rows.length} cashbook account(s) set up</span>
      </div>
      <FlashMessage flash={flash} />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Account name</th><th>Account no.</th><th>Type</th><th className="num">Opening balance</th><th className="num">Balance today</th><th>Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted">No cashbook accounts set up yet</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link className="link font-semibold" href={`/cashbook/accounts/${r.id}`}>{r.name}</Link></td><td>{r.accountNo}</td><td>{CASHBOOK_TYPES[r.type] ?? r.type}</td>
                <td className="num">{money(r.openingBalance)}</td><td className="num font-semibold">{money(r.balance)}</td>
                <td className="whitespace-nowrap">
                  <Link className="btn btn-sm" href={`/cashbook/accounts/${r.id}`}>Ledger</Link>{" "}
                  <button className="btn btn-sm" onClick={() => { form.setFlash(null); setEdit({ id: r.id, name: r.name, accountNo: r.accountNo, type: r.type, openingBalance: String(r.openingBalance) }); }}>Edit</button>{" "}
                  <button className="btn btn-sm btn-danger" disabled={pending} onClick={async () => {
                    if (await confirm(`Are you sure you want to delete the cashbook account "${r.name}"?`)) await call(() => deleteCashbookAccount(r.id));
                  }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && <tfoot><tr className="font-semibold"><td colSpan={4} className="px-3 py-2">Total</td><td className="num px-3">{money(total)}</td><td /></tr></tfoot>}
        </table>
      </div>
      {edit && (
        <Modal title={edit.id ? `Edit ${edit.name}` : "New cashbook account"} onClose={() => setEdit(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); form.call(() => saveCashbookAccount(edit), (r) => { setEdit(null); setFlash({ kind: "ok", text: r.message ?? "" }); }); }}>
            <Field label="Account name"><input className="input" autoFocus placeholder="e.g. MPESA AC" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Account no."><input className="input" placeholder="Bank or M-Pesa number (optional)" value={edit.accountNo} onChange={(e) => setEdit({ ...edit, accountNo: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
              {Object.entries(CASHBOOK_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Opening balance"><input className="input" inputMode="decimal" value={edit.openingBalance} onChange={(e) => setEdit({ ...edit, openingBalance: e.target.value })} /></Field>
            <FlashMessage flash={form.flash} />
            <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={form.pending}>{edit.id ? "Update" : "Save"}</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
