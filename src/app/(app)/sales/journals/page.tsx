import type { Metadata } from "next";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { JournalManager } from "./manager";

export const metadata: Metadata = { title: "Customer Journals" };

export default async function CustomerJournalsPage({ searchParams }: { searchParams: Promise<{ q?: string; from?: string; to?: string }> }) {
  const user = await requirePage("s-journals");
  const { q = "", from, to } = await searchParams;
  const t = q.trim().toLowerCase();
  const J = schema.partyJournals;
  const rows = (await db.select().from(J)
    .where(and(eq(J.orgId, user.orgId), eq(J.kind, "CUSTOMER"), from ? gte(J.date, from) : undefined, to ? lte(J.date, to) : undefined))
    .orderBy(desc(J.date), desc(J.no)).limit(1000))
    .filter((j) => !t || [j.no, j.partyName, j.reference, j.reason].some((f) => f.toLowerCase().includes(t)))
    .map((j) => ({ id: j.id, no: j.no, date: j.date, customerId: j.customerId ?? "", customerName: j.partyName, type: j.type, amount: j.amount, reference: j.reference, reason: j.reason, status: j.status, createdByName: j.createdByName, postedByName: j.postedByName ?? "" }));
  return (
    <>
      <PageHeader title="Customer Journals" subtitle="Adjust a customer balance. Debit increases what the customer owes (e.g. opening balance, charges); credit reduces it (e.g. discount allowed, bad debt written off). Posting needs verification and locks the entry." />
      <ListControls dates placeholder="Search entry no, customer, reference, description" />
      <JournalManager rows={rows} />
    </>
  );
}
