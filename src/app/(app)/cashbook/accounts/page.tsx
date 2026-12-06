import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { cashbookBalances } from "@/lib/cashbook-posting";
import { today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { CashbookManager } from "./manager";

export const metadata: Metadata = { title: "Cashbook Acc Setup" };

export default async function CashbookAccountsPage() {
  const user = await requirePage("cb-acc-setup");
  const A = schema.cashbookAccounts;
  const [accounts, bal] = await Promise.all([
    db.select().from(A).where(eq(A.orgId, user.orgId)).orderBy(asc(A.name)),
    cashbookBalances(db, user.orgId, today()),
  ]);
  const rows = accounts.map((a) => ({ id: a.id, name: a.name, accountNo: a.accountNo, type: a.type, openingBalance: a.openingBalance, balance: bal.get(a.id) ?? a.openingBalance }));
  return (
    <>
      <PageHeader title="Cashbook Acc Setup" subtitle="Cash, bank and M-Pesa accounts. Balance = opening balance + posted receipts − posted payments − posted expenses." />
      <CashbookManager rows={rows} />
    </>
  );
}
