"use client";

import { useState } from "react";
import { Modal } from "@/components/dialogs";
import { Field } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { CURRENCIES, money, SUPPLIER_CATEGORIES } from "@/lib/format";
import { deleteSuppliers, saveSupplier, setSuppliersBlocked, type SupplierInput } from "./actions";

type Row = {
  id: string; code: string; name: string; category: string; email: string; phone: string; country: string; town: string;
  currency: string; creditLimit: number; openingBalance: number; pin: string; blocked: boolean; balance: number;
};

const blank: SupplierInput = { name: "", category: "Trade Creditors", email: "", phone: "254", country: "Kenya", town: "NAIROBI", currency: "Kshs", creditLimit: "", pin: "" };

export function SupplierManager({ rows, total }: { rows: Row[]; total: number }) {
  const [sel, setSel] = useState<string[]>([]);
  const [edit, setEdit] = useState<(SupplierInput & { code?: string; balance?: number }) | null>(null);
  const [inquiry, setInquiry] = useState<Row | null>(null);
  const { pending, flash, setFlash, call, confirm } = useAction();
  const one = () => (sel.length === 1 ? rows.find((r) => r.id === sel[0]) : undefined);
  const open = (r: Row) => setEdit({ id: r.id, code: r.code, balance: r.balance, name: r.name, category: r.category, email: r.email, phone: r.phone, country: r.country, town: r.town, currency: r.currency, creditLimit: String(r.creditLimit), pin: r.pin });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => setEdit({ ...blank })}>+ New</button>
        <button className="btn" onClick={() => { const r = one(); if (r) open(r); else setFlash({ kind: "error", text: "Select one supplier to edit." }); }}>Edit</button>
        <button className="btn" onClick={() => { const r = one(); if (r) setInquiry(r); else setFlash({ kind: "error", text: "Select one supplier for an inquiry." }); }}>Inquiry</button>
        <button className="btn" disabled={pending} onClick={() => call(() => setSuppliersBlocked(sel, true))}>Block</button>
        <button className="btn" disabled={pending} onClick={() => call(() => setSuppliersBlocked(sel, false))}>Unblock</button>
        <button className="btn btn-danger" disabled={pending} onClick={async () => {
          if (!sel.length) return setFlash({ kind: "error", text: "Select the suppliers to delete first." });
          if (await confirm(`Are you sure you want to delete ${sel.length} supplier(s)? This action cannot be undone.`)) await call(() => deleteSuppliers(sel), () => setSel([]));
        }}>Delete</button>
        <span className="ml-auto text-sm text-muted"><b className="text-ink">{rows.length}</b> suppliers displayed out of <b className="text-ink">{total}</b> suppliers</span>
      </div>
      <FlashMessage flash={flash} />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
            <th>SupplierID</th><th>SupplierName</th><th>Category</th><th>Email</th><th>Phone</th><th>Country</th><th>Town</th><th>Curr</th>
            <th className="num">CreditLimit</th><th className="num">Balance</th><th>Blocked</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={12} className="py-10 text-center text-muted">No suppliers match your search.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={sel.includes(r.id) ? "bg-primary/5" : ""}>
                <td><input type="checkbox" aria-label="Select row" checked={sel.includes(r.id)} onChange={() => setSel((s) => s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id])} /></td>
                <td><button className="link font-mono" onClick={() => open(r)}>{r.code}</button></td>
                <td>{r.name}</td><td>{r.category}</td><td>{r.email}</td><td>{r.phone}</td><td>{r.country}</td><td>{r.town}</td><td>{r.currency}</td>
                <td className="num">{money(r.creditLimit)}</td><td className="num">{money(r.balance)}</td>
                <td><input type="checkbox" disabled checked={r.blocked} aria-label="Blocked" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {edit && <SupplierForm value={edit} onClose={() => setEdit(null)} onSaved={(m) => { setEdit(null); setFlash({ kind: "ok", text: m }); }} />}
      {inquiry && (
        <Modal title={inquiry.name} onClose={() => setInquiry(null)}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {([
              ["Supplier ID", inquiry.code], ["Category", inquiry.category], ["Town", inquiry.town], ["Country", inquiry.country],
              ["Phone", inquiry.phone], ["Email", inquiry.email], ["PIN", inquiry.pin], ["Credit limit", `${inquiry.currency} ${money(inquiry.creditLimit)}`],
              ["Balance", money(inquiry.balance)], ["Available credit", money(inquiry.creditLimit - inquiry.balance)], ["Status", inquiry.blocked ? "Blocked" : "Active"],
            ] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v || "—"}</dd></div>)}
          </dl>
        </Modal>
      )}
    </div>
  );
}

function SupplierForm({ value, onClose, onSaved }: { value: SupplierInput & { code?: string; balance?: number }; onClose: () => void; onSaved: (m: string) => void }) {
  const [v, setV] = useState(value);
  const { pending, flash, call } = useAction();
  const set = (k: keyof SupplierInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Modal title={v.id ? `Edit supplier ${v.code}` : "New supplier"} onClose={onClose} wide>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); call(() => saveSupplier(v), (r) => onSaved(r.message ?? "Saved.")); }}>
        <Field label="Supplier ID"><input className="input" readOnly value={v.code ?? "Auto-generated"} /></Field>
        <Field label="Supplier name"><input className="input" value={v.name} onChange={set("name")} autoFocus /></Field>
        <Field label="Category"><select className="input" value={v.category} onChange={set("category")}>{SUPPLIER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Email"><input className="input" value={v.email} onChange={set("email")} /></Field>
        <Field label="Phone"><input className="input" value={v.phone} onChange={set("phone")} /></Field>
        <Field label="Country"><input className="input" value={v.country} onChange={set("country")} /></Field>
        <Field label="Town"><input className="input" value={v.town} onChange={set("town")} /></Field>
        <Field label="Currency"><select className="input" value={v.currency} onChange={set("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Credit limit (0 blocks supplier invoices)"><input className="input" inputMode="decimal" value={v.creditLimit} onChange={set("creditLimit")} /></Field>
        <Field label="KRA PIN"><input className="input" value={v.pin} onChange={set("pin")} /></Field>
        <Field label="Balance"><input className="input" readOnly value={money(v.balance ?? 0)} /></Field>
        <div className="sm:col-span-2"><FlashMessage flash={flash} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={pending}>{v.id ? "Update" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
