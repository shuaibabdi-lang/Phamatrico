import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { SupplierInvoiceEditor } from "../editor";

export const metadata: Metadata = { title: "Supplier Invoice" };

export default async function SupplierInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("p-supplier-invoices");
  const { id } = await params;
  const P = schema.purchaseDocs, L = schema.purchaseDocLines;
  const [d] = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id), eq(P.kind, "SUP_INV")));
  if (!d) notFound();
  const lines = await db.select().from(L).where(eq(L.docId, id)).orderBy(asc(L.lineNo));
  return (
    <SupplierInvoiceEditor key={`${d.id}-${d.status}`}
      doc={{
        id: d.id, no: d.no, status: d.status, createdByName: d.createdByName, postedByName: d.postedByName ?? "",
        date: d.date, supplierId: d.supplierId ?? "", supplierName: d.supplierName, payDue: d.payDue ?? "", supplierDate: d.supplierDate ?? "",
        orderNo: d.orderNo, reference: d.reference, grn: d.grn, purchaseCode: d.purchaseCode, cuNo: d.cuNo, comments: d.comments,
        currency: d.currency, exchRate: d.exchRate == null ? "" : String(d.exchRate),
      }}
      lines={lines.map((l) => ({
        itemId: l.itemId, code: l.code, name: l.name, packSize: Number(l.packSize), qty: l.qty, bonus: l.bonus, price: l.price,
        discPct: l.discPct, vatPct: l.vatPct, batches: l.batches, unitCost: l.unitCost,
      }))}
    />
  );
}
