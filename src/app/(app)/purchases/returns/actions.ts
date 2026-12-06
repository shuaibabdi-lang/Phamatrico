"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { docTotals, round4 } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { assertPeriodOpen } from "@/lib/company";
import { checkReturnLines, postGoodsReturnedTx, returnableLines, type ReturnableLine } from "@/lib/purchases-posting";

const P = schema.purchaseDocs;
const L = schema.purchaseDocLines;
const KEY = "p-goods-returned";

export async function loadReturnable(supplierId: string) {
  const user = await requireAction(KEY);
  return returnableLines(db, user.orgId, supplierId);
}

export type GrInput = {
  id?: string; date: string; supplierId: string; reason: string; cuNo: string;
  lines: { sourceLineId: string; batch: string; expiry: string; qty: number }[];
};

export async function saveGoodsReturned(input: GrInput) {
  return run<{ id: string; no: string }>(async () => {
    const user = await requireAction(KEY);
    if (!input.date) throw new AppError("Choose the date.");
    if (!input.supplierId) throw new AppError("Choose the supplier invoice to return from.");
    if (!input.lines.length) throw new AppError("Add at least one line before saving.");
    return db.transaction(async (tx) => {
      await assertPeriodOpen(tx, user.orgId, input.date);
      const [sup] = await tx.select().from(schema.suppliers).where(and(eq(schema.suppliers.orgId, user.orgId), eq(schema.suppliers.id, input.supplierId)));
      if (!sup) throw new AppError("Supplier not found.");
      const src = new Map<string, ReturnableLine>((await returnableLines(tx, user.orgId, sup.id, input.lines.map((l) => l.sourceLineId))).map((s) => [s.sourceLineId, s]));
      const lines = input.lines.map((l, i) => {
        const s = src.get(l.sourceLineId);
        if (!s) throw new AppError("Choose documents of the same supplier only.");
        return {
          lineNo: i + 1, itemId: s.itemId, code: s.code, name: s.name, packSize: s.packSize, pw: "P" as const,
          qty: round4(l.qty), price: s.pricePerPiece, discPct: s.discPct, vatPct: s.vatPct,
          batch: l.batch, expiry: l.expiry, sourceLineId: s.sourceLineId,
        };
      });
      await checkReturnLines(tx, user.orgId, sup.id, lines);
      const amount = docTotals(lines).total;
      const reference = [...new Set(lines.map((l) => src.get(l.sourceLineId)!.invoiceNo))].join(", ");
      // The return reason is kept in comments (printed as SPECIAL INSTRUCTIONS).
      const h = { date: input.date, supplierId: sup.id, supplierName: sup.name, comments: input.reason.trim(), cuNo: input.cuNo.trim(), reference, amount };
      let id = input.id, no: string;
      if (id) {
        const [cur] = await tx.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id), eq(P.kind, "GOODS_RET"))).for("update");
        if (!cur) throw new AppError("Goods returned not found.");
        if (cur.status === "POSTED") throw new AppError("This goods returned is already posted.");
        await tx.update(P).set(h).where(eq(P.id, id));
        await tx.delete(L).where(eq(L.docId, id));
        no = cur.no;
      } else {
        no = await nextNo(tx, user.orgId, "GOODS_RET");
        const [d] = await tx.insert(P).values({ orgId: user.orgId, kind: "GOODS_RET", no, ...h, createdByName: user.display }).returning({ id: P.id });
        id = d.id;
      }
      await tx.insert(L).values(lines.map((l) => ({ ...l, orgId: user.orgId, docId: id! })));
      return { message: `Goods Returned ${no} saved as a draft.`, data: { id: id!, no } };
    });
  });
}

export async function postGoodsReturned(id: string, v: Verification) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [d] = await db.select({ no: P.no }).from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id)));
    if (!d) throw new AppError("Goods returned not found.");
    const by = await verifyPoster(user, v, `post goods returned ${d.no}`);
    await db.transaction((tx) => postGoodsReturnedTx(tx, user.orgId, id, by));
    return { message: `Goods Returned ${d.no} posted.` };
  });
}

export async function deleteGoodsReturned(ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Tick the goods returned to delete.");
    const rows = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.kind, "GOODS_RET"), inArray(P.id, ids)));
    if (rows.some((r) => r.status === "POSTED")) throw new AppError("Posted documents cannot be deleted. Tick drafts only.");
    await db.delete(P).where(and(eq(P.orgId, user.orgId), inArray(P.id, rows.map((r) => r.id))));
    return { message: `${rows.length} draft(s) deleted.` };
  });
}
