"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { deleteExpenseAccount, saveExpenseAccount, type ExpenseAccountInput } from "./actions";

type Row = { id: string; name: string; code: string };
const blank: ExpenseAccountInput = { name: "", code: "" };

export function ExpenseAccountManager({ rows }: { rows: Row[] }) {
  const [v, setV] = useState<ExpenseAccountInput>(blank);
  const { pending, flash, call, confirm } = useAction();
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <form className="card card-pad h-fit space-y-3" onSubmit={(e) => { e.preventDefault(); call(() => saveExpenseAccount(v), () => setV(blank)); }}>
        <h2 className="h2">{v.id ? "Edit expense account" : "New expense account"}</h2>
        <Field label="Account name"><input className="input" placeholder="e.g. RENT, ELECTRICITY" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Account code (optional)"><input className="input" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} /></Field>
        <FlashMessage flash={flash} />
        <div className="flex gap-2"><button className="btn btn-primary" disabled={pending}>{v.id ? "Update" : "Save"}</button>
          <button type="button" className="btn" onClick={() => setV(blank)}>{v.id ? "New" : "Clear"}</button></div>
      </form>
      <div className="card overflow-x-auto">
        <div className="border-b border-line px-4 py-3 text-sm text-muted">{rows.length} expense account(s) set up</div>
        <table className="tbl">
          <thead><tr><th>Account name</th><th>Account code</th><th>Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={3} className="py-10 text-center text-muted">No expense accounts set up yet</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}><td className="font-semibold">{r.name}</td><td>{r.code}</td>
                <td className="whitespace-nowrap"><button className="btn btn-sm" onClick={() => setV({ id: r.id, name: r.name, code: r.code })}>Edit</button>{" "}
                  <button className="btn btn-sm btn-danger" disabled={pending} onClick={async () => {
                    if (await confirm(`Are you sure you want to delete the expense account "${r.name}"?`)) await call(() => deleteExpenseAccount(r.id), () => v.id === r.id && setV(blank));
                  }}>Delete</button></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
