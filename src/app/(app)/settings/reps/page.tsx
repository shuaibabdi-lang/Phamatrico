import type { Metadata } from "next";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { firstOfMonth, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { RepsForm } from "./form";

export const metadata: Metadata = { title: "Sales Representatives" };

export default async function RepsPage() {
  const me = await requirePage("co-reps");
  const reps = await db.select().from(schema.salesReps).where(eq(schema.salesReps.orgId, me.orgId)).orderBy(sql`lower(${schema.salesReps.name})`);
  const sales = await db.execute<{ rep: string; total: string }>(sql`
    select sales_rep as rep, sum(amount) as total from sales_docs
    where org_id = ${me.orgId} and status = 'POSTED' and kind in ('CASH_INV','SALES_INV')
      and date between ${firstOfMonth()} and ${today()}
    group by sales_rep`);
  const month = new Map(sales.map((s) => [s.rep, Number(s.total)]));
  return (
    <>
      <PageHeader
        title="Sales Representatives"
        subtitle="Sales representatives appear in the Sales Rep list on quotations, cash and sales invoices. Targets are monthly. Sales this month adds up the posted cash and sales invoices for each name. Renaming someone does not change their past invoices."
      />
      <RepsForm key={reps.map((r) => r.id + r.name + r.target).join("|")} initial={reps.map((r) => ({ id: r.id, name: r.name, target: r.target, month: month.get(r.name) ?? 0 }))} />
    </>
  );
}
