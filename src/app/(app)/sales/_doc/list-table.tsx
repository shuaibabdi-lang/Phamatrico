"use client";

import Link from "next/link";
import { useState } from "react";
import type { SalesKind } from "@/db/schema";
import { dmy, money } from "@/lib/format";
import { MODULES } from "@/lib/sales-core";
import { StatusBadge, TableCard } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";
import { deleteSalesDocs } from "./actions";

export type Row = { id: string; no: string; date: string; amount: number; acct: string; name: string; ref: string; items: number; printed: number; status: string; doneBy: string };

export function DocTable({ kind, rows, footer }: { kind: SalesKind; rows: Row[]; footer: React.ReactNode }) {
  const conf = MODULES[kind];
  const [sel, setSel] = useState<string[]>([]);
  const { pending, flash, setFlash, call, confirm } = useAction();
  const isInv = kind === "CASH_INV" || kind === "SALES_INV";
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const del = async () => {
    if (!sel.length) return setFlash({ kind: "error", text: isInv ? "Select an invoice to delete first." : `Select the ${conf.single} to delete first.` });
    const chosen = rows.filter((r) => sel.includes(r.id));
    if (chosen.some((r) => r.status === "POSTED")) {
      return setFlash({ kind: "error", text: isInv ? "Posted invoices cannot be deleted." : kind === "QUOTE" ? "This quotation has been posted and cannot be deleted." : "Posted documents cannot be deleted. Tick drafts only." });
    }
    if (!(await confirm(`Delete ${chosen.length} draft(s) (${chosen.map((r) => r.no).join(", ")})? This cannot be undone.`))) return;
    const r = await call(() => deleteSalesDocs(kind, sel));
    if (r.ok) setSel([]);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-danger btn-sm" onClick={del} disabled={pending}>Delete</button>
        <span className="text-xs text-muted">{sel.length ? `${sel.length} selected` : "Tick drafts to delete them. Open a document to edit, post or print it."}</span>
      </div>
      <FlashMessage flash={flash} />
      <TableCard footer={footer}>
        <table className="tbl">
          <thead>
            <tr>
              <th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
              <th>Doc Number</th><th>Date</th>{kind !== "DELIVERY_NOTE" && <th className="num">Amount</th>}<th>Curr</th><th>Acct</th><th>AcctName</th>
              <th>{kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? "Invoice Ref" : "AcctRef"}</th><th className="num">Items</th>
              {isInv && <th className="num">Printed</th>}<th>Status</th><th>Done By</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={12} className="py-10 text-center text-muted">No records to display</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={sel.includes(r.id) ? "bg-primary/5" : ""}>
                <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.no}`} /></td>
                <td><Link className="link font-mono" href={`${conf.route}/${r.id}`}>{r.no}</Link></td>
                <td>{dmy(r.date)}</td>{kind !== "DELIVERY_NOTE" && <td className="num">{money(r.amount)}</td>}<td>KSh</td>
                <td className="font-mono text-xs">{r.acct}</td><td>{r.name}</td><td className="text-xs">{r.ref}</td><td className="num">{r.items}</td>
                {isInv && <td className="num">{r.printed}</td>}<td><StatusBadge status={r.status} /></td><td className="text-xs">{r.doneBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>
    </div>
  );
}
