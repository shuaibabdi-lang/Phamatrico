"use client";

import { useState } from "react";
import type { InvoiceAppearance, PaymentDetails } from "@/db/schema";
import { FlashMessage, useAction } from "@/components/use-action";
import { saveInvoiceAppearance } from "../actions";

const DEFAULTS: InvoiceAppearance = {
  titleCash: "CASH INVOICE", titleSales: "SALES INVOICE",
  batch: true, bonus: true, disc: true, vat: true, due: true, ref: true, outstanding: true, sigs: true,
  terms: [
    "Goods once sold are not refundable.", "{payment}", "For any queries, contact us on the above numbers.",
    "Check batch numbers, expiry dates and quantities on delivery. Report shortages or damage within 24 hours.",
  ],
  sig: ["Goods removed by", "Confirmed by", "Delivered by", "Received by"],
};

const TOGGLES: [keyof InvoiceAppearance, string][] = [
  ["batch", "Batch and expiry under item names"], ["bonus", "Bonus quantity"], ["disc", "Discount column"],
  ["vat", "VAT column"], ["due", "Due date"], ["ref", "Reference and sales rep"],
  ["outstanding", "Outstanding balance"], ["sigs", "Signature lines"],
];

export function InvoiceForm({ inv: initInv, pay: initPay }: { inv: InvoiceAppearance; pay: PaymentDetails }) {
  const [inv, setInv] = useState(initInv);
  const [pay, setPay] = useState(initPay);
  const { flash, setFlash, call, pending } = useAction();
  const arr = (k: "terms" | "sig", i: number, v: string) => setInv({ ...inv, [k]: inv[k].map((x, j) => (j === i ? v : x)) });

  return (
    <form className="grid max-w-5xl gap-5 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); call(() => saveInvoiceAppearance(inv, pay)); }}>
      <section className="card card-pad space-y-4">
        <h2 className="h2">Titles and columns</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Cash invoice title</label><input className="input" value={inv.titleCash} onChange={(e) => setInv({ ...inv, titleCash: e.target.value })} /></div>
          <div><label className="label">Sales invoice title</label><input className="input" value={inv.titleSales} onChange={(e) => setInv({ ...inv, titleSales: e.target.value })} /></div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {TOGGLES.map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={!!inv[k]} onChange={(e) => setInv({ ...inv, [k]: e.target.checked })} />
              {label}
            </label>
          ))}
        </div>
        <h3 className="h2 pt-2">Signature labels</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {inv.sig.map((s, i) => <input key={i} className="input" value={s} onChange={(e) => arr("sig", i, e.target.value)} placeholder={DEFAULTS.sig[i]} />)}
        </div>
      </section>
      <section className="card card-pad space-y-4">
        <h2 className="h2">Terms and conditions</h2>
        {inv.terms.map((t, i) => (
          <div key={i}><label className="label">Term {i + 1}</label><input className="input" value={t} onChange={(e) => arr("terms", i, e.target.value)} /></div>
        ))}
        <p className="text-xs text-muted">Blank terms are left out. {"{payment}"} becomes, for example, “Payment within 30 days from the date of invoice.”</p>
        <h2 className="h2 pt-2">Payment details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["bank", "Bank name"], ["accName", "Account name"], ["accNo", "Account number"], ["paybill", "M-Pesa paybill no."], ["paybillAcc", "A/C NO (paybill account)"]] as [keyof PaymentDetails, string][]).map(([k, label]) => (
            <div key={k}><label className="label">{label}</label><input className="input" value={pay[k]} onChange={(e) => setPay({ ...pay, [k]: e.target.value })} /></div>
          ))}
        </div>
        <p className="text-xs text-muted">A/C NO is printed on the invoice. If it is left blank, the customer&apos;s code is printed instead.</p>
      </section>
      <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
        <button className="btn btn-primary" disabled={pending}>Save invoice appearance</button>
        <button type="button" className="btn" onClick={() => { setInv(DEFAULTS); setFlash({ kind: "info", text: "Reset to the default invoice layout. Save to keep it." }); }}>Reset to defaults</button>
        <div className="flex-1"><FlashMessage flash={flash} /></div>
      </div>
    </form>
  );
}
