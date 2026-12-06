"use client";

import { useState } from "react";
import { Modal } from "@/components/dialogs";
import { Field } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { COUNTIES, CUSTOMER_CATEGORIES, money, PAY_TERMS } from "@/lib/format";
import { deleteCustomers, saveCustomer, setCustomersBlocked, type CustomerInput } from "./actions";

type Row = {
  id: string; code: string; name: string; email: string; phone: string; county: string; town: string; category: string;
  creditLimit: number; payTerm: string; pin: string; blocked: boolean; registered: boolean; customerType: "cash" | "sales"; balance: number;
};
type Form = CustomerInput & { code?: string; balance?: number };

const blank: Form = { name: "", email: "", phone: "254", county: "", town: "", category: "RETAIL CUSTOMERS", creditLimit: "", payTerm: "Cash on Delivery", pin: "", registered: true, customerType: "" };

export function CustomerManager({ rows, shown, total, pager }: { rows: Row[]; shown: number; total: number; pager: React.ReactNode }) {
  const [sel, setSel] = useState<string[]>([]);
  const [edit, setEdit] = useState<Form | null>(null);
  const [inquiry, setInquiry] = useState<Row | null>(null);
  const { pending, flash, setFlash, call, confirm } = useAction();
  const one = () => (sel.length === 1 ? rows.find((r) => r.id === sel[0]) : undefined);
  const open = (r: Row) => setEdit({
    id: r.id, code: r.code, balance: r.balance, name: r.name, email: r.email, phone: r.phone, county: r.county, town: r.town, category: r.category,
    creditLimit: String(r.creditLimit), payTerm: r.payTerm, pin: r.pin, registered: r.registered, customerType: r.customerType,
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => setEdit({ ...blank })}>+ New</button>
        <button className="btn" onClick={() => { const r = one(); if (r) open(r); else setFlash({ kind: "error", text: "Select one customer to edit." }); }}>Edit</button>
        <button className="btn" onClick={() => { const r = one(); if (r) setInquiry(r); else setFlash({ kind: "error", text: "Select one customer for an inquiry." }); }}>Inquiry</button>
        <button className="btn" disabled={pending} onClick={() => call(() => setCustomersBlocked(sel, true), () => setSel([]))}>Block</button>
        <button className="btn" disabled={pending} onClick={() => call(() => setCustomersBlocked(sel, false), () => setSel([]))}>Unblock</button>
        <button className="btn btn-danger" disabled={pending} onClick={async () => {
          if (!sel.length) return setFlash({ kind: "error", text: "Select the customers to delete first." });
          if (await confirm(`Are you sure you want to delete ${sel.length} customer(s)? This action cannot be undone.`)) await call(() => deleteCustomers(sel), () => setSel([]));
        }}>Delete</button>
        <span className="ml-auto text-sm text-muted"><b className="text-ink">{shown}</b> customers displayed out of <b className="text-ink">{total}</b> customers</span>
      </div>
      <FlashMessage flash={flash} />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
            <th>CustomerID</th><th>CustomerName</th><th>Type</th><th>Email</th><th>Phone</th><th>Location</th><th>CategoryName</th>
            <th className="num">CreditLimit</th><th className="num">Balance</th><th>Pin</th><th>Blocked</th><th>Registered</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={13} className="py-10 text-center text-muted">No customers match your search.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={sel.includes(r.id) ? "bg-primary/5" : ""}>
                <td><input type="checkbox" aria-label={`Select ${r.code}`} checked={sel.includes(r.id)} onChange={() => setSel((s) => s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id])} /></td>
                <td><button className="link font-mono" onClick={() => open(r)}>{r.code}</button></td>
                <td>{r.name}</td><td className="text-xs">{r.customerType === "sales" ? "Sales" : "Cash"}</td><td>{r.email}</td><td>{r.phone}</td>
                <td>{[r.county, r.town].filter(Boolean).join(", ")}</td><td>{r.category}</td>
                <td className="num">{money(r.creditLimit)}</td><td className="num">{money(r.balance)}</td><td className="font-mono text-xs">{r.pin}</td>
                <td><input type="checkbox" disabled checked={r.blocked} aria-label="Blocked" /></td>
                <td><input type="checkbox" disabled checked={r.registered} aria-label="Registered" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pager}

      {edit && <CustomerForm value={edit} onClose={() => setEdit(null)} onSaved={(m) => { setEdit(null); setFlash({ kind: "ok", text: m }); }} />}
      {inquiry && (
        <Modal title={inquiry.name} onClose={() => setInquiry(null)}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {([
              ["Customer ID", inquiry.code], ["Category", inquiry.category], ["Location", inquiry.county], ["Town", inquiry.town],
              ["Customer type", inquiry.customerType === "sales" ? "Sales invoice" : "Cash invoice"], ["Phone", inquiry.phone], ["Email", inquiry.email],
              ["PIN", inquiry.pin], ["Credit limit", money(inquiry.creditLimit)], ["Pay term", inquiry.payTerm], ["Balance", money(inquiry.balance)],
              ["Available credit", money(inquiry.creditLimit - inquiry.balance)],
              ["Status", `${inquiry.blocked ? "Blocked" : "Active"}, ${inquiry.registered ? "registered" : "not registered"}`],
            ] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v || "—"}</dd></div>)}
          </dl>
        </Modal>
      )}
    </div>
  );
}

function CustomerForm({ value, onClose, onSaved }: { value: Form; onClose: () => void; onSaved: (m: string) => void }) {
  const [v, setV] = useState(value);
  const { pending, flash, call } = useAction();
  const set = (k: keyof CustomerInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const chooseType = (t: "cash" | "sales") =>
    setV({ ...v, customerType: t, payTerm: t === "cash" ? "Cash on Delivery" : v.payTerm === "Cash on Delivery" ? "30 days" : v.payTerm });
  return (
    <Modal title={v.id ? `Edit customer ${v.code}` : "New customer"} onClose={onClose} wide>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); call(() => saveCustomer(v), (r) => onSaved(r.message ?? "Saved.")); }}>
        <Field label="Customer ID (auto-generated)"><input className="input" readOnly value={v.code ?? "Auto-generated"} /></Field>
        <Field label="Customer name"><input className="input" value={v.name} onChange={set("name")} autoFocus /></Field>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-muted">Customer type</span>
          <div className="flex gap-2">
            <button type="button" className={`btn ${v.customerType === "cash" ? "btn-primary" : ""}`} onClick={() => chooseType("cash")}>Cash invoice</button>
            <button type="button" className={`btn ${v.customerType === "sales" ? "btn-primary" : ""}`} onClick={() => chooseType("sales")}>Sales invoice</button>
          </div>
          <p className="mt-1 text-xs text-muted">Cash customers get Cash Invoices. Credit customers get Sales Invoices. Change this when a cash customer moves to credit.</p>
        </div>
        <Field label="Email"><input className="input" value={v.email} onChange={set("email")} /></Field>
        <Field label="Phone"><input className="input" value={v.phone} onChange={set("phone")} /></Field>
        <Field label="Location (county)">
          <select className="input" value={v.county} onChange={set("county")}><option value="">Select county</option>{COUNTIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Town"><input className="input" value={v.town} onChange={set("town")} placeholder="Actual town, e.g. Westlands" /></Field>
        <Field label="Category name"><select className="input" value={v.category} onChange={set("category")}>{CUSTOMER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Pay term"><select className="input" value={v.payTerm} onChange={set("payTerm")}>{PAY_TERMS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Credit limit KSh (0 = no credit allowed)"><input className="input" inputMode="decimal" value={v.creditLimit} onChange={set("creditLimit")} /></Field>
        <Field label="KRA PIN"><input className="input" value={v.pin} onChange={set("pin")} /></Field>
        <Field label="Balance"><input className="input" readOnly value={money(v.balance ?? 0)} /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={v.registered} onChange={(e) => setV({ ...v, registered: e.target.checked })} />
          Registered (branded invoices, quotations and statements)
        </label>
        <div className="sm:col-span-2"><FlashMessage flash={flash} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={pending}>{v.id ? "Update" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
