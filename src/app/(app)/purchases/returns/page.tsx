import type { Metadata } from "next";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { dmy, money, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { DocList } from "../_ui/doc-list";
import { like, readParams, type SearchParams } from "../_ui/params";
import { deleteGoodsReturned } from "./actions";

export const metadata: Metadata = { title: "Goods Returned" };

export default async function ReturnsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-goods-returned");
  const p = await readParams(searchParams);
  const sp = await searchParams;
  const q = p("q"), from = "from" in sp ? p("from") : today(), to = "to" in sp ? p("to") : today();
  const P = schema.purchaseDocs;
  const docs = await db.select().from(P)
    .where(and(eq(P.orgId, user.orgId), eq(P.kind, "GOODS_RET"), from ? gte(P.date, from) : undefined, to ? lte(P.date, to) : undefined))
    .orderBy(desc(P.date), desc(P.no)).limit(1000);
  const rows = docs.filter((d) => like(q, d.no, d.supplierName, d.reference)).map((d) => ({
    id: d.id, href: `/purchases/returns/${d.id}`, status: d.status,
    cells: [d.no, dmy(d.date), money(d.amount), "KSh", d.supplierName, d.reference, d.createdByName],
  }));
  return (
    <>
      <PageHeader title="Goods Returned" subtitle="Return stock to a supplier against a posted supplier invoice. The list opens on today; change the dates to see other days." />
      <ListControls dates placeholder="Search number, supplier, source invoice" />
      <DocList noun="goods returned" newHref="/purchases/returns/new" deleteAction={deleteGoodsReturned}
        cols={[{ label: "DocNumber" }, { label: "DocDate" }, { label: "Doc Amount", num: true }, { label: "Curr" }, { label: "AcctName" }, { label: "AcctRef" }, { label: "DoneBy" }]}
        rows={rows} />
    </>
  );
}
