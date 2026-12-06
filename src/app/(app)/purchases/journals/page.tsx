import type { Metadata } from "next";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { like, readParams, type SearchParams } from "../_ui/params";
import { JournalManager } from "./manager";

export const metadata: Metadata = { title: "Supplier Journals" };

export default async function SupplierJournalsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-supplier-journals");
  const p = await readParams(searchParams);
  const q = p("q"), from = p("from"), to = p("to");
  const J = schema.partyJournals;
  const rows = (await db.select().from(J)
    .where(and(eq(J.orgId, user.orgId), eq(J.kind, "SUPPLIER"), from ? gte(J.date, from) : undefined, to ? lte(J.date, to) : undefined))
    .orderBy(desc(J.date), desc(J.no)).limit(1000))
    .filter((j) => like(q, j.no, j.partyName, j.reference, j.reason))
    .map((j) => ({ id: j.id, no: j.no, date: j.date, supplierId: j.supplierId ?? "", supplierName: j.partyName, type: j.type, amount: j.amount, reference: j.reference, reason: j.reason, status: j.status, createdByName: j.createdByName, postedByName: j.postedByName ?? "" }));
  return (
    <>
      <PageHeader title="Supplier Journals" subtitle="Adjust a supplier balance. Credit increases what we owe (e.g. opening balance, charges); debit reduces it (e.g. discount received, correction)." />
      <ListControls dates placeholder="Search entry no, supplier, reference, description" />
      <JournalManager rows={rows} />
    </>
  );
}
