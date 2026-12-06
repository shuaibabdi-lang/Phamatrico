import type { Metadata } from "next";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { dmy, today } from "@/lib/format";
import { journalDescription } from "@/lib/inventory-posting";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { peekNo } from "@/lib/numbering";
import { readParams, type SearchParams } from "../_ui/params";
import { JournalsManager, type JournalRow } from "./manager";

export const metadata: Metadata = { title: "Inventory Journal" };

export default async function JournalsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("inv-journal");
  const p = await readParams(searchParams);
  const q = p("q").trim().toLowerCase(), from = p("from"), to = p("to");
  const m = schema.stockMovements, it = schema.items;
  const base = and(eq(m.orgId, user.orgId), inArray(m.docType, ["EXPIRED", "EXCESS"]));
  const rows = await db.select({ m, code: it.code, name: it.description, packSize: it.packSize })
    .from(m).innerJoin(it, eq(it.id, m.itemId))
    .where(and(base, from ? gte(m.date, from) : undefined, to ? lte(m.date, to) : undefined))
    .orderBy(desc(m.date), desc(m.no));
  const anyAtAll = rows.length > 0 || (await db.select({ id: m.id }).from(m).where(base).limit(1)).length > 0;
  const list: JournalRow[] = rows
    .map(({ m: r, code, name, packSize }) => ({
      id: r.id, no: r.no, date: r.date, itemId: r.itemId, code, name, packSize: Number(packSize) || 1,
      description: journalDescription(r.docType, r.note), docType: r.docType as "EXPIRED" | "EXCESS", reference: r.reference, note: r.note,
      batch: r.batch, expiry: r.expiry, io: r.io, qty: r.qty, enteredQty: r.enteredQty ?? r.qty, pw: r.pw,
      unitCost: r.unitCost, total: r.total, user: r.userName, posted: r.posted, postedBy: r.postedByName ?? "",
    }))
    .filter((r) => !q || [r.no, r.code, r.name, r.description, r.reference, r.user, r.batch, dmy(r.date)].some((x) => String(x).toLowerCase().includes(q)));
  return (
    <>
      <PageHeader title="Inventory Journal" subtitle="Remove expired stock or receive excess stock. Journals change stock only when posted." />
      <ListControls dates placeholder="Search number, item, description, reference, user, batch" />
      <JournalsManager rows={list} nextNo={await peekNo(db, user.orgId, "journal")} today={today()} user={user.display}
        emptyText={anyAtAll ? "No journals match the current search or dates." : "No records to display"} />
    </>
  );
}
