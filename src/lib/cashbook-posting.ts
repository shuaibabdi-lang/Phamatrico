import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { schema, type Executor } from "@/db";
import { AppError } from "./errors";
import { assertPeriodOpen } from "./company";
import { openCustomerInvoices, openSupplierInvoices, type OpenInvoice } from "./balances";
import { round2 } from "./format";

const T = schema.cashTransactions;
const A = schema.allocations;

export type CashKind = "RECEIPT" | "PAYMENT";
export type AllocInput = { docId: string; amount: number };

/** Open invoices of the party (only posted allocations count, so a draft's own allocations are not subtracted). */
export function openInvoicesFor(ex: Executor, kind: CashKind, orgId: string, partyId: string): Promise<OpenInvoice[]> {
  return kind === "RECEIPT" ? openCustomerInvoices(ex, orgId, partyId) : openSupplierInvoices(ex, orgId, partyId);
}

export async function validateAllocations(ex: Executor, kind: CashKind, orgId: string, partyId: string, allocs: AllocInput[], amount: number) {
  if (!allocs.length) return;
  const open = new Map((await openInvoicesFor(ex, kind, orgId, partyId)).map((o) => [o.id, o]));
  const table = kind === "RECEIPT" ? schema.salesDocs : schema.purchaseDocs;
  const nos = new Map(
    (await ex.select({ id: table.id, no: table.no }).from(table).where(and(eq(table.orgId, orgId), inArray(table.id, allocs.map((a) => a.docId)))))
      .map((r) => [r.id, r.no]),
  );
  let sum = 0;
  for (const a of allocs) {
    const o = open.get(a.docId);
    const no = nos.get(a.docId) ?? "?";
    if (!o) throw new AppError(`Invoice ${no} is no longer open.`);
    if (!(a.amount > 0)) throw new AppError(`Enter the amount to allocate to ${no}.`);
    if (a.amount > o.open + 0.001) throw new AppError(`The allocation to ${no} is more than its balance.`);
    sum += a.amount;
  }
  if (round2(sum) > round2(amount) + 0.001) throw new AppError("The allocations are more than the amount.");
}

/** Post a receipt or payment. Allocations are re-validated with the party row locked. */
export async function postCashTx(tx: Executor, orgId: string, id: string, postedBy: string) {
  const [doc] = await tx.select().from(T).where(and(eq(T.orgId, orgId), eq(T.id, id))).for("update");
  if (!doc) throw new AppError("Document not found.");
  if (doc.status === "POSTED") throw new AppError(doc.kind === "RECEIPT" ? "This receipt is already posted." : "This payment is already posted.");
  await assertPeriodOpen(tx, orgId, doc.date);
  if (!doc.cashbookId) throw new AppError("Choose the cashbook account before posting.");
  const partyId = doc.kind === "RECEIPT" ? doc.customerId : doc.supplierId;
  if (partyId) {
    const pt = doc.kind === "RECEIPT" ? schema.customers : schema.suppliers;
    await tx.select({ id: pt.id }).from(pt).where(eq(pt.id, partyId)).for("update");
    const allocs = await tx.select().from(A).where(eq(A.cashTxId, id));
    await validateAllocations(tx, doc.kind, orgId, partyId,
      allocs.map((a) => ({ docId: (a.salesDocId ?? a.purchaseDocId)!, amount: Number(a.amount) })), doc.amount);
  }
  await tx.update(T).set({ status: "POSTED", postedByName: postedBy, postedAt: new Date() }).where(eq(T.id, id));
  return doc;
}

/* ---------- Cashbook ledger ---------- */

export type CashbookRow = { date: string; no: string; type: "RCP" | "PAY" | "EXP"; party: string; reference: string; inflow: number; outflow: number; balance: number };

export async function cashbookLedger(ex: Executor, orgId: string, accountId: string, from: string, to: string) {
  const [acc] = await ex.select().from(schema.cashbookAccounts)
    .where(and(eq(schema.cashbookAccounts.orgId, orgId), eq(schema.cashbookAccounts.id, accountId)));
  if (!acc) throw new AppError("Cashbook account not found.");
  const rows = await ex.execute<{ date: string; no: string; type: CashbookRow["type"]; party: string; reference: string; inflow: string; outflow: string }>(sql`
    select date::text as date, no, case when kind = 'RECEIPT' then 'RCP' else 'PAY' end as type, name as party, reference,
           case when kind = 'RECEIPT' then amount else 0 end as inflow, case when kind = 'PAYMENT' then amount else 0 end as outflow, created_at
      from cash_transactions where org_id = ${orgId} and cashbook_id = ${accountId} and status = 'POSTED' and date <= ${to}
    union all
    select e.date::text, e.no, 'EXP', coalesce(nullif(e.payee,''), a.name), e.reference, 0, e.amount, e.created_at
      from expenses e join expense_accounts a on a.id = e.account_id
      where e.org_id = ${orgId} and e.cashbook_id = ${accountId} and e.status = 'POSTED' and e.date <= ${to}
    order by date, created_at`);
  let bf = Number(acc.openingBalance);
  let bal = 0;
  const lines: CashbookRow[] = [];
  for (const r of rows) {
    const d = Number(r.inflow) - Number(r.outflow);
    if (r.date < from) { bf += d; continue; }
    if (!lines.length) bal = bf;
    bal += d;
    lines.push({ ...r, inflow: Number(r.inflow), outflow: Number(r.outflow), balance: round2(bal) });
  }
  const totals = lines.reduce((t, l) => ({ inflow: t.inflow + l.inflow, outflow: t.outflow + l.outflow }), { inflow: 0, outflow: 0 });
  return { account: acc, bf: round2(bf), lines, closing: round2(lines.length ? bal : bf), totals };
}

/** Balance of every cashbook account as at a date. */
export async function cashbookBalances(ex: Executor, orgId: string, asOf: string) {
  const rows = await ex.execute<{ id: string; bal: string }>(sql`
    select c.id, c.opening_balance
      + coalesce((select sum(case when t.kind = 'RECEIPT' then t.amount else -t.amount end) from cash_transactions t
                  where t.cashbook_id = c.id and t.status = 'POSTED' and t.date <= ${asOf}), 0)
      - coalesce((select sum(e.amount) from expenses e where e.cashbook_id = c.id and e.status = 'POSTED' and e.date <= ${asOf}), 0) as bal
    from cashbook_accounts c where c.org_id = ${orgId}`);
  return new Map(rows.map((r) => [r.id, round2(Number(r.bal))]));
}
