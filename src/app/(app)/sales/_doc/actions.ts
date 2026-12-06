"use server";

import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SalesKind } from "@/db/schema";
import { can, requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { addDays, pcsPer, round4, today } from "@/lib/format";
import { MODULES, type DocPayload } from "@/lib/sales-core";
import { deleteDrafts, invoiceChecks, loadDoc, openSourceLines, postDoc, saveDoc } from "@/lib/sales-post";
import { onHandMap } from "@/lib/stock";

const D = schema.salesDocs;

export async function saveSalesDoc(kind: SalesKind, id: string | null, payload: DocPayload) {
  return run<{ id: string; no: string }>(async () => {
    const user = await requireAction(MODULES[kind].perm);
    const r = await db.transaction((tx) => saveDoc(tx, { orgId: user.orgId, display: user.display }, kind, id, payload));
    const conf = MODULES[kind];
    const msg = kind === "QUOTE" ? (id ? "Quotation updated." : "Quotation created.")
      : kind === "CREDIT_NOTE" ? `Credit Note ${r.no} saved as a draft.`
      : kind === "DELIVERY_NOTE" ? `Delivery note ${r.no} saved as a draft.`
      : id ? `${conf.title.replace("Invoice", "invoice")} updated.` : `${conf.title.replace("Invoice", "invoice")} ${r.no} created.`;
    return { message: msg, data: r };
  });
}

export async function postSalesDoc(kind: SalesKind, id: string, cred: Verification) {
  return run<{ id: string; no: string }>(async () => {
    const user = await requireAction(MODULES[kind].perm);
    const { doc, belowMin } = await invoiceChecks(db, user.orgId, id);
    if (doc.kind !== kind) throw new AppError("This document belongs to another module.");
    if (belowMin && !can(user, "perm-sell-below-min")) throw new AppError("Cannot sell below minimum price");
    const label = `post ${MODULES[kind].single} ${doc.no}${belowMin ? " at a price below minimum" : ""}`;
    const postedBy = await verifyPoster(user, cred, belowMin ? "sell below minimum price" : label, belowMin);
    await db.transaction((tx) => postDoc(tx, { orgId: user.orgId, display: user.display }, id, postedBy));
    const conf = MODULES[kind];
    const msg = kind === "QUOTE" ? "Quotation posted successfully." : kind === "CREDIT_NOTE" ? `Credit Note ${doc.no} posted.`
      : `${conf.title.charAt(0) + conf.title.slice(1).toLowerCase()} ${doc.no} posted.`;
    return { message: msg, data: { id, no: doc.no } };
  });
}

export async function deleteSalesDocs(kind: SalesKind, ids: string[]) {
  return run(async () => {
    const user = await requireAction(MODULES[kind].perm);
    if (!ids.length) throw new AppError(kind === "CREDIT_NOTE" ? "Tick the credit note to delete." : "Select a document to delete first.");
    const docs = await db.transaction((tx) => deleteDrafts(tx, user.orgId, kind, ids));
    return { message: docs.length === 1 ? `${MODULES[kind].title} deleted.` : `${docs.length} draft(s) deleted.` };
  });
}

/** Printing an invoice counts a copy; the next print shows PRINT COPY - (printed + 1). */
export async function markPrinted(id: string) {
  return run<{ copy: number }>(async () => {
    const user = await requireAction("s-invoice", "s-cash-inv", "s-quotes", "s-credit", "s-dnote");
    const [r] = await db.update(D).set({ printed: sql`${D.printed} + 1` })
      .where(and(eq(D.orgId, user.orgId), eq(D.id, id))).returning({ printed: D.printed });
    return { data: { copy: r?.printed ?? 1 } };
  });
}

/** Invoice editor -> Convert -> Copy to Quotation. */
export async function copyToQuotation(payload: DocPayload) {
  return run<{ id: string; no: string }>(async () => {
    const user = await requireAction("s-quotes", "s-invoice", "s-cash-inv");
    if (!payload.customerId || !payload.lines.length) throw new AppError("Choose a customer and add items before converting.");
    const r = await db.transaction((tx) => saveDoc(tx, { orgId: user.orgId, display: user.display }, "QUOTE", null, {
      ...payload, date: today(), expiry: addDays(today(), 30), sourceDocId: null, tendered: null,
      lines: payload.lines.map((l) => ({ ...l, requested: null, sourceLineId: null, batch: "", expiry: "" })),
    }));
    return { message: `A new quotation ${r.no} was created from these items.`, data: r };
  });
}

/* ---------- Pickers for the editors ---------- */

export type SourceDoc = { id: string; no: string; date: string; kind: string; customerId: string | null; customerName: string; amount: number; reference: string; salesRep: string };

export async function listSourceInvoices(forKind: "CREDIT_NOTE" | "DELIVERY_NOTE", opts: { customerId?: string | null; from?: string; to?: string; q?: string }) {
  const user = await requireAction(MODULES[forKind].perm);
  const t = `%${(opts.q ?? "").trim()}%`;
  const rows = await db.select().from(D).where(and(
    eq(D.orgId, user.orgId), eq(D.status, "POSTED"), inArray(D.kind, ["CASH_INV", "SALES_INV"]),
    opts.customerId ? eq(D.customerId, opts.customerId) : undefined,
    opts.from ? gte(D.date, opts.from) : undefined, opts.to ? lte(D.date, opts.to) : undefined,
    opts.q?.trim() ? or(ilike(D.no, t), ilike(D.customerName, t), ilike(D.reference, t)) : undefined,
  )).orderBy(desc(D.date), desc(D.no)).limit(100);
  return rows.map((r): SourceDoc => ({ id: r.id, no: r.no, date: r.date, kind: r.kind, customerId: r.customerId, customerName: r.customerName, amount: r.amount, reference: r.reference, salesRep: r.salesRep }));
}

export async function sourceInvoiceLines(forKind: "CREDIT_NOTE" | "DELIVERY_NOTE", invoiceId: string, excludeDocId: string | null) {
  const user = await requireAction(MODULES[forKind].perm);
  const r = await openSourceLines(db, user.orgId, forKind, invoiceId, excludeDocId);
  return r.lines.map((l) => ({
    id: l.id, itemId: l.itemId, code: l.code, name: l.name, packSize: l.packSize, pw: l.pw, qty: l.qty, bonus: l.bonus,
    price: l.price, discPct: l.discPct, vatPct: l.vatPct, batch: l.batch, expiry: l.expiry,
    totalPieces: l.totalPieces, openPieces: l.openPieces, docNo: r.doc.no, customerId: r.doc.customerId, customerName: r.doc.customerName,
  }));
}

/** Quotations for "New from quotation": customer type must match the invoice module; shows pending per line. */
export async function listPendingQuotes(forKind: "CASH_INV" | "SALES_INV", opts: { q?: string; from?: string; to?: string }) {
  const user = await requireAction(MODULES[forKind].perm);
  const t = `%${(opts.q ?? "").trim()}%`;
  const rows = await db.select({ d: D, ctype: schema.customers.customerType }).from(D)
    .leftJoin(schema.customers, eq(schema.customers.id, D.customerId))
    .where(and(eq(D.orgId, user.orgId), eq(D.kind, "QUOTE"),
      opts.from ? gte(D.date, opts.from) : undefined, opts.to ? lte(D.date, opts.to) : undefined,
      opts.q?.trim() ? or(ilike(D.no, t), ilike(D.customerName, t), ilike(D.reference, t), ilike(D.orderNo, t)) : undefined))
    .orderBy(desc(D.date), desc(D.no)).limit(100);
  const want = MODULES[forKind].customerType;
  return rows.filter((r) => (r.ctype ?? "cash") === want).map((r) => ({ id: r.d.id, no: r.d.no, date: r.d.date, customerName: r.d.customerName, amount: r.d.amount, reference: r.d.reference, status: r.d.status }));
}

export async function quoteProgress(quoteId: string) {
  const user = await requireAction("s-invoice", "s-cash-inv");
  const { lines } = await loadDoc(db, user.orgId, quoteId);
  const done = await doneByItem(user.orgId, quoteId);
  const stock = await onHandMap(db, user.orgId, lines.map((l) => l.itemId));
  return lines.map((l) => {
    const per = pcsPer(l.pw, l.packSize);
    const d = done.get(l.itemId) ?? 0;
    const pending = Math.max(0, round4(l.qty - d));
    const st = round4((stock.get(l.itemId) ?? 0) / per);
    return { code: l.code, name: l.name, pw: l.pw, price: l.price, qty: l.qty, done: d, pending, stock: st, toFill: Math.max(0, Math.min(pending, st)) };
  });
}

/** Quantity already invoiced against a quotation, per item (drafts included). */
async function doneByItem(orgId: string, quoteId: string) {
  const rows = await db.execute<{ item_id: string; q: string }>(sql`
    select l.item_id, sum(l.qty) as q from sales_doc_lines l join sales_docs d on d.id = l.doc_id
    where d.org_id = ${orgId} and d.source_doc_id = ${quoteId} and d.kind in ('CASH_INV','SALES_INV') group by l.item_id`);
  return new Map(rows.map((r) => [r.item_id, Number(r.q)]));
}

/** Previous sales of an item (posted cash and sales invoices), newest first. */
export async function itemSalesHistory(itemId: string, customerId?: string | null) {
  const user = await requireAction();
  const rows = await db.execute<{ code: string; name: string; date: string; no: string; qty: string; pw: string; price: string; bonus: string; disc_pct: string }>(sql`
    select coalesce(c.code, '') as code, d.customer_name as name, d.date::text as date, d.no, l.qty, l.pw, l.price, l.bonus, l.disc_pct
    from sales_doc_lines l join sales_docs d on d.id = l.doc_id left join customers c on c.id = d.customer_id
    where d.org_id = ${user.orgId} and l.item_id = ${itemId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV')
      ${customerId ? sql`and d.customer_id = ${customerId}` : sql``}
    order by d.date desc, d.no desc limit 50`);
  return rows.map((r) => ({ ...r, qty: Number(r.qty), price: Number(r.price), bonus: Number(r.bonus), disc: Number(r.disc_pct) }));
}
