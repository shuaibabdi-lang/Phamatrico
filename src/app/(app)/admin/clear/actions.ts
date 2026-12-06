"use server";

import { and, eq, inArray, or, sql } from "drizzle-orm";
import type { Column } from "drizzle-orm";
import { db, schema } from "@/db";
import { clearPlan } from "./plan";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";

const posted = (t: { status: Column }) => eq(t.status, "POSTED");

export async function clearPosted(v: Verification) {
  return run(async () => {
    const me = await requireAction("sec-clear");
    await verifyPoster(me, v, "clear posted records", true);
    const s = schema;
    const backup = await db.transaction(async (tx) => {
      const o = me.orgId;
      const plan = await clearPlan(tx, o);
      const total = plan.reduce((a, p) => a + p.count, 0);
      if (!total) throw new AppError("No posted records to clear.");

      const salesDocs = await tx.select().from(s.salesDocs).where(and(eq(s.salesDocs.orgId, o), posted(s.salesDocs)));
      const purchaseDocs = await tx.select().from(s.purchaseDocs).where(and(eq(s.purchaseDocs.orgId, o), posted(s.purchaseDocs)));
      const cashTx = await tx.select().from(s.cashTransactions).where(and(eq(s.cashTransactions.orgId, o), posted(s.cashTransactions)));
      const journals = await tx.select().from(s.partyJournals).where(and(eq(s.partyJournals.orgId, o), posted(s.partyJournals)));
      const expenses = await tx.select().from(s.expenses).where(and(eq(s.expenses.orgId, o), posted(s.expenses)));
      const takes = await tx.select().from(s.stockTakes).where(and(eq(s.stockTakes.orgId, o), eq(s.stockTakes.status, "POSTED")));
      const sIds = salesDocs.map((d) => d.id), pIds = purchaseDocs.map((d) => d.id), cIds = cashTx.map((d) => d.id);
      const docIds = [...sIds, ...pIds, ...takes.map((t) => t.id)];
      const movements = await tx.select().from(s.stockMovements).where(and(eq(s.stockMovements.orgId, o),
        docIds.length ? or(eq(s.stockMovements.posted, true), inArray(s.stockMovements.docId, docIds)) : eq(s.stockMovements.posted, true)));
      const salesLines = sIds.length ? await tx.select().from(s.salesDocLines).where(inArray(s.salesDocLines.docId, sIds)) : [];
      const purchaseLines = pIds.length ? await tx.select().from(s.purchaseDocLines).where(inArray(s.purchaseDocLines.docId, pIds)) : [];
      const allocs = await tx.select().from(s.allocations).where(and(eq(s.allocations.orgId, o), or(
        cIds.length ? inArray(s.allocations.cashTxId, cIds) : sql`false`,
        sIds.length ? inArray(s.allocations.salesDocId, sIds) : sql`false`,
        pIds.length ? inArray(s.allocations.purchaseDocId, pIds) : sql`false`,
      )));

      if (allocs.length) await tx.delete(s.allocations).where(inArray(s.allocations.id, allocs.map((a) => a.id)));
      if (movements.length) await tx.delete(s.stockMovements).where(inArray(s.stockMovements.id, movements.map((m) => m.id)));
      if (sIds.length) await tx.delete(s.salesDocs).where(inArray(s.salesDocs.id, sIds));
      if (pIds.length) await tx.delete(s.purchaseDocs).where(inArray(s.purchaseDocs.id, pIds));
      if (cIds.length) await tx.delete(s.cashTransactions).where(inArray(s.cashTransactions.id, cIds));
      if (journals.length) await tx.delete(s.partyJournals).where(inArray(s.partyJournals.id, journals.map((j) => j.id)));
      if (expenses.length) await tx.delete(s.expenses).where(inArray(s.expenses.id, expenses.map((e) => e.id)));
      if (takes.length) await tx.delete(s.stockTakes).where(inArray(s.stockTakes.id, takes.map((t) => t.id)));

      return {
        exportedAt: new Date().toISOString(), organization: me.orgName, total,
        salesDocs, salesLines, purchaseDocs, purchaseLines, cashTransactions: cashTx, allocations: allocs,
        partyJournals: journals, expenses, stockTakes: takes, stockMovements: movements,
      };
    });
    return { message: `Cleared ${backup.total} posted records. A backup file was downloaded.`, data: JSON.stringify(backup, null, 1) };
  });
}
