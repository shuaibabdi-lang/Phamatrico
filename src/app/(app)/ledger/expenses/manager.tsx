"use client";

import { useState } from "react";
import { Field, StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { money, round2, today } from "@/lib/format";
import { deleteExpense, postExpense, saveExpense, type ExpenseInput } from "./actions";

type Row = { id: string; no: string; date: string; accountId: string; account: string; payee: string; mode: string; cashbookId: string; paidFrom: string; reference: string; description: string; amount: number; by: string; status: string };
type Opt = { id: string; name: string };
const MODES = ["Cash", "Bank Transfer", "M-Pesa", "Cheque"];

export function ExpenseManager({ rows, accounts, cashbooks }: { rows: Row[]; accounts: Opt[]; cashbooks: Opt[] }) {
  const blank = (): ExpenseInput => ({ date: today(), accountId: "", payee: "", amount: "", cashbookId: "", mode: "Cash", reference: "", description: "" });
  const [v, setV] = useState<ExpenseInput & { no?: string }>(blank);
  const { pending, flash, setFlash, call, post, confirm } = useAction();
  const set = (k: keyof ExpenseInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  return (
    <div className="space-y-4">
      <form className="card card-pad grid gap-3 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); call(() => saveExpense(v), () => setV(blank())); }}>
        <h2 className="h2 md:col-span-4">{v.id ? `Edit expense ${v.no}` : "Record expense"}</h2>
        <Field label="Date"><input type="date" className="input" value={v.date} onChange={set("date")} /></Field>
        <Field label="Expense account"><select className="input" value={v.accountId} onChange={set("accountId")}>
          <option value="">Choose…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Paid to"><input className="input" value={v.payee} onChange={set("payee")} /></Field>
        <Field label="Amount"><input className="input" inputMode="decimal" value={v.amount} onChange={set("amount")} /></Field>
        <Field label="Paid from"><select className="input" value={v.cashbookId} onChange={set("cashbookId")}>
          <option value="">None</option>{cashbooks.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Mode"><select className="input" value={v.mode} onChange={set("mode")}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Reference"><input className="input" value={v.reference} onChange={set("reference")} /></Field>
        <Field label="Description"><input className="input" value={v.description} onChange={set("description")} /></Field>
        <div className="flex gap-2 md:col-span-4">
          <button className="btn btn-primary" disabled={pending}>{v.id ? "Update" : "Record"}</button>
          {v.id && <button type="button" className="btn" onClick={() => setV(blank())}>Cancel edit</button>}
        </div>
      </form>
      <FlashMessage flash={flash} />
      <div className="flex justify-between text-sm"><span className="text-muted">{rows.length} expense(s) in the period</span><span>Total: <b>KSh {money(total)}</b></span></div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Doc No</th><th>Date</th><th>Expense account</th><th>Paid to</th><th>Mode</th><th>Paid from</th><th>Reference</th><th>Description</th><th className="num">Amount</th><th>Recorded by</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={12} className="py-10 text-center text-muted">No expenses recorded for this period</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono">{r.no}</td><td>{r.date}</td><td>{r.account}</td><td>{r.payee}</td><td>{r.mode}</td><td>{r.paidFrom}</td>
                <td>{r.reference}</td><td>{r.description}</td><td className="num">{money(r.amount)}</td><td>{r.by}</td>
                <td>{r.status === "POSTED" ? <StatusBadge status="POSTED" /> : <span className="badge badge-draft"><span className="h-1.5 w-1.5 rounded-full bg-danger" />Unposted</span>}</td>
                <td className="whitespace-nowrap">{r.status === "POSTED" ? <span className="text-xs text-muted">Locked</span> : <>
                  <button className="btn btn-sm btn-primary" disabled={pending} onClick={() => post(`post expense ${r.no}`, (c) => postExpense(r.id, c))}>Post</button>{" "}
                  <button className="btn btn-sm" onClick={() => { setFlash(null); setV({ id: r.id, no: r.no, date: r.date, accountId: r.accountId, payee: r.payee, amount: String(r.amount), cashbookId: r.cashbookId, mode: r.mode, reference: r.reference, description: r.description }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>{" "}
                  <button className="btn btn-sm btn-danger" disabled={pending} onClick={async () => {
                    if (await confirm(`Are you sure you want to delete expense ${r.no} for KSh ${money(r.amount)} (${r.account})?`)) await call(() => deleteExpense(r.id), () => v.id === r.id && setV(blank()));
                  }}>Delete</button></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
