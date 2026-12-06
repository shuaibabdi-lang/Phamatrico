import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ExpenseAccountManager } from "./manager";

export const metadata: Metadata = { title: "Expense Account Setup" };

export default async function ExpenseAccountsPage() {
  const user = await requirePage("gl-exp-setup");
  const A = schema.expenseAccounts;
  const rows = await db.select({ id: A.id, name: A.name, code: A.code }).from(A).where(eq(A.orgId, user.orgId)).orderBy(asc(A.name));
  return (
    <>
      <PageHeader title="Expense Account Setup" subtitle="Accounts that expenses are recorded against, e.g. RENT, ELECTRICITY, SALARIES." />
      <ExpenseAccountManager rows={rows} />
    </>
  );
}
