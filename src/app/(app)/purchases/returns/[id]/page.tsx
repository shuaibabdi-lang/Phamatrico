import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { ReturnEditor } from "../editor";

export const metadata: Metadata = { title: "Goods Returned" };

export default async function ReturnPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("p-goods-returned");
  const { id } = await params;
  const P = schema.purchaseDocs, L = schema.purchaseDocLines;
  const [d] = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id), eq(P.kind, "GOODS_RET")));
  if (!d) notFound();
  const lines = await db.select().from(L).where(eq(L.docId, id)).orderBy(asc(L.lineNo));
  return (
    <ReturnEditor key={`${d.id}-${d.status}`}
      doc={{ id: d.id, no: d.no, status: d.status, createdByName: d.createdByName, date: d.date, supplierId: d.supplierId ?? "", supplierName: d.supplierName, reason: d.comments, cuNo: d.cuNo }}
      lines={lines.map((l) => ({ sourceLineId: l.sourceLineId!, code: l.code, name: l.name, batch: l.batch, expiry: l.expiry, qty: l.qty, price: l.price, discPct: l.discPct, vatPct: l.vatPct, src: "" }))}
    />
  );
}
