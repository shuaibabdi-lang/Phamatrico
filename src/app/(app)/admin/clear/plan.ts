import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Column } from "drizzle-orm";
import { schema, type Executor } from "@/db";

const posted = (t: { status: Column }) => eq(t.status, "POSTED");

export type ClearPlan = { label: string; count: number }[];

export async function clearPlan(ex: Executor, orgId: string): Promise<ClearPlan> {
  const count = async (q: Promise<{ n: number }[]>) => (await q)[0].n;
  const n = sql<number>`count(*)::int`;
  const s = schema;
  const salesKinds: [string, string][] = [["CASH_INV", "Cash invoices"], ["SALES_INV", "Sales invoices"], ["QUOTE", "Quotations"], ["CREDIT_NOTE", "Credit notes"], ["DELIVERY_NOTE", "Delivery notes"]];
  const plan: ClearPlan = [];
  for (const [k, label] of salesKinds) {
    plan.push({ label, count: await count(ex.select({ n }).from(s.salesDocs).where(and(eq(s.salesDocs.orgId, orgId), eq(s.salesDocs.kind, k as never), posted(s.salesDocs)))) });
  }
  plan.push({ label: "Supplier invoices", count: await count(ex.select({ n }).from(s.purchaseDocs).where(and(eq(s.purchaseDocs.orgId, orgId), eq(s.purchaseDocs.kind, "SUP_INV"), posted(s.purchaseDocs)))) });
  plan.push({ label: "Goods returned", count: await count(ex.select({ n }).from(s.purchaseDocs).where(and(eq(s.purchaseDocs.orgId, orgId), eq(s.purchaseDocs.kind, "GOODS_RET"), posted(s.purchaseDocs)))) });
  plan.push({ label: "Customer receipts", count: await count(ex.select({ n }).from(s.cashTransactions).where(and(eq(s.cashTransactions.orgId, orgId), eq(s.cashTransactions.kind, "RECEIPT"), posted(s.cashTransactions)))) });
  plan.push({ label: "Supplier payments", count: await count(ex.select({ n }).from(s.cashTransactions).where(and(eq(s.cashTransactions.orgId, orgId), eq(s.cashTransactions.kind, "PAYMENT"), posted(s.cashTransactions)))) });
  plan.push({ label: "Customer and supplier journals", count: await count(ex.select({ n }).from(s.partyJournals).where(and(eq(s.partyJournals.orgId, orgId), posted(s.partyJournals)))) });
  plan.push({ label: "Expenses", count: await count(ex.select({ n }).from(s.expenses).where(and(eq(s.expenses.orgId, orgId), posted(s.expenses)))) });
  plan.push({ label: "Stock takes", count: await count(ex.select({ n }).from(s.stockTakes).where(and(eq(s.stockTakes.orgId, orgId), eq(s.stockTakes.status, "POSTED")))) });
  plan.push({ label: "Stock movement lines", count: await count(ex.select({ n }).from(s.stockMovements).where(and(eq(s.stockMovements.orgId, orgId), eq(s.stockMovements.posted, true)))) });
  return plan;
}
