import type { Metadata } from "next";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { firstOfMonth, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { like, readParams, type SearchParams } from "@/app/(app)/purchases/_ui/params";
import { ExpenseManager } from "./manager";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("gl-expenses");
  const p = await readParams(searchParams);
  const sp = await searchParams;
  const q = p("q"), from = "from" in sp ? p("from") : firstOfMonth(), to = "to" in sp ? p("to") : today();
  const E = schema.expenses, A = schema.expenseAccounts, CB = schema.cashbookAccounts;
  const [accounts, cashbooks, list] = await Promise.all([
    db.select({ id: A.id, name: A.name }).from(A).where(eq(A.orgId, user.orgId)).orderBy(asc(A.name)),
    db.select({ id: CB.id, name: CB.name }).from(CB).where(eq(CB.orgId, user.orgId)).orderBy(asc(CB.name)),
    db.select().from(E).where(and(eq(E.orgId, user.orgId), from ? gte(E.date, from) : undefined, to ? lte(E.date, to) : undefined))
      .orderBy(desc(E.date), desc(E.no)).limit(2000),
  ]);
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const cbName = new Map(cashbooks.map((c) => [c.id, c.name]));
  const rows = list.map((e) => ({
    id: e.id, no: e.no, date: e.date, accountId: e.accountId, account: accName.get(e.accountId) ?? "", payee: e.payee, mode: e.mode,
    cashbookId: e.cashbookId ?? "", paidFrom: cbName.get(e.cashbookId ?? "") ?? "", reference: e.reference, description: e.description,
    amount: e.amount, by: e.postedByName || e.createdByName, status: e.status,
  })).filter((r) => like(q, r.no, r.account, r.payee, r.reference, r.description, r.amount, r.mode, r.paidFrom));
  return (
    <>
      <PageHeader title="Expenses" subtitle={`Record an expense, then post it with a password. Posted expenses are locked and reduce the paid-from cashbook. The list opens on this month${"from" in sp || "to" in sp ? "" : ` (${from} to ${to})`}.`} />
      <ListControls dates placeholder="Search number, account, payee, reference, description" />
      <ExpenseManager rows={rows} accounts={accounts} cashbooks={cashbooks} />
    </>
  );
}
