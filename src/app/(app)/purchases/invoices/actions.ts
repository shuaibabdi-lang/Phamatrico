"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { BatchSplit } from "@/db/schema";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { CURRENCIES, docTotals, round4 } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { assertPeriodOpen } from "@/lib/company";
import { supplierCreditCheck } from "@/lib/balances";
import { checkBatches, postSupplierInvoiceTx } from "@/lib/purchases-posting";

const P = schema.purchaseDocs;
const L = schema.purchaseDocLines;
const KEY = "p-supplier-invoices";

export type SupInvLineInput = { itemId: string; qty: number; bonus: number; price: number; discPct: number; vatPct: number; batches: BatchSplit[] };
export type SupInvInput = {
  id?: string; date: string; supplierId: string; supplierName: string; payDue: string; supplierDate: string; orderNo: string;
  reference: string; grn: string; purchaseCode: string; cuNo: string; comments: string; currency: string; exchRate: string;
  lines: SupInvLineInput[];
};

export async function saveSupplierInvoice(input: SupInvInput) {
  return run<{ id: string; no: string }>(async () => {
    const user = await requireAction(KEY);
    if (!input.date) throw new AppError("Choose the invoice date.");
    if (!input.supplierId) throw new AppError("Enter the supplier ID.");
    if (!input.supplierName.trim()) throw new AppError("Enter the supplier name.");
    if (!input.reference.trim()) throw new AppError("Enter the reference.");
    if (!input.lines.length) throw new AppError("Add at least one item.");

    return db.transaction(async (tx) => {
      await assertPeriodOpen(tx, user.orgId, input.date);
      const [sup] = await tx.select().from(schema.suppliers).where(and(eq(schema.suppliers.orgId, user.orgId), eq(schema.suppliers.id, input.supplierId)));
      if (!sup) throw new AppError("Enter the supplier ID.");
      if (sup.blocked) throw new AppError(`${sup.name} is blocked. Unblock the supplier first.`);
      const items = new Map((await tx.select().from(schema.items)
        .where(and(eq(schema.items.orgId, user.orgId), inArray(schema.items.id, input.lines.map((l) => l.itemId))))).map((i) => [i.id, i]));

      const lines = input.lines.map((l, i) => {
        const it = items.get(l.itemId);
        if (!it) throw new AppError(`Line ${i + 1}: the item no longer exists.`);
        if (!(l.qty > 0)) throw new AppError("Enter a quantity greater than zero.");
        if (!(l.bonus >= 0)) throw new AppError("Enter a valid bonus.");
        if (!(l.price >= 0)) throw new AppError("Enter a valid unit cost.");
        if (!(l.discPct >= 0 && l.discPct <= 100)) throw new AppError("Discount must be between 0 and 100.");
        if (!(l.vatPct >= 0 && l.vatPct <= 100)) throw new AppError("VAT % cannot be more than 100.");
        const row = {
          lineNo: i + 1, itemId: it.id, code: it.code, name: it.description, packSize: Number(it.packSize) || 1, pw: "W" as const,
          qty: round4(l.qty), bonus: round4(l.bonus), price: round4(l.price), discPct: l.discPct, vatPct: l.vatPct,
          batches: l.batches.map((b) => ({ batch: b.batch.trim().toUpperCase(), expiry: b.expiry, qty: round4(Number(b.qty)) })),
        };
        checkBatches(row, i);
        return row;
      });
      const amount = docTotals(lines).total;
      const header = {
        date: input.date, supplierId: sup.id, supplierName: input.supplierName.trim().toUpperCase(),
        payDue: input.payDue || null, supplierDate: input.supplierDate || null, orderNo: input.orderNo.trim(),
        reference: input.reference.trim(), grn: input.grn.trim(),
        purchaseCode: input.purchaseCode === "PURCHASE-IMPORT" ? "PURCHASE-IMPORT" : "PURCHASE-LOCAL",
        cuNo: input.cuNo.trim(), comments: input.comments.trim(),
        currency: CURRENCIES.includes(input.currency) ? input.currency : "Kshs",
        exchRate: input.exchRate.trim() ? Number(input.exchRate) || null : null, amount,
      };
      let id = input.id, no: string;
      if (id) {
        const [cur] = await tx.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id), eq(P.kind, "SUP_INV"))).for("update");
        if (!cur) throw new AppError("Supplier invoice not found.");
        if (cur.status === "POSTED") throw new AppError("This invoice is posted and cannot be edited.");
        await tx.update(P).set(header).where(eq(P.id, id));
        await tx.delete(L).where(eq(L.docId, id));
        no = cur.no;
      } else {
        no = await nextNo(tx, user.orgId, "SUP_INV");
        const [d] = await tx.insert(P).values({ orgId: user.orgId, kind: "SUP_INV", no, ...header, createdByName: user.display }).returning({ id: P.id });
        id = d.id;
      }
      await tx.insert(L).values(lines.map((l) => ({ ...l, orgId: user.orgId, docId: id! })));
      return { message: input.id ? "Supplier invoice updated." : `Supplier invoice ${no} saved.`, data: { id: id!, no } };
    });
  });
}

/** Credit check before asking for the password. */
export async function checkSupplierInvoice(id: string) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [d] = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id)));
    if (!d) throw new AppError("Supplier invoice not found.");
    if (d.status === "POSTED") throw new AppError("This invoice is posted and cannot be edited.");
    if (d.supplierId) await supplierCreditCheck(db, user.orgId, d.supplierId, d.amount);
  });
}

export async function postSupplierInvoice(id: string, v: Verification) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [d] = await db.select({ no: P.no }).from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id)));
    if (!d) throw new AppError("Supplier invoice not found.");
    const by = await verifyPoster(user, v, `post supplier invoice ${d.no}`);
    await db.transaction((tx) => postSupplierInvoiceTx(tx, user.orgId, id, by));
    return { message: `Supplier invoice ${d.no} posted. Stock received.` };
  });
}

export async function deleteSupplierInvoices(ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select the supplier invoices to delete first.");
    const rows = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.kind, "SUP_INV"), inArray(P.id, ids)));
    if (rows.some((r) => r.status === "POSTED")) throw new AppError("Posted supplier invoices cannot be deleted, because their stock is already received.");
    await db.delete(P).where(and(eq(P.orgId, user.orgId), inArray(P.id, rows.map((r) => r.id))));
    return { message: rows.length === 1 && ids.length === 1 ? "Supplier invoice deleted." : `${rows.length} invoice(s) deleted.` };
  });
}
