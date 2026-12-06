import type { Metadata } from "next";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { dmy, money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { DocList } from "../_ui/doc-list";
import { like, readParams, type SearchParams } from "../_ui/params";
import { deleteSupplierInvoices } from "./actions";

export const metadata: Metadata = { title: "Supplier Invoices" };

export default async function SupplierInvoicesPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-supplier-invoices");
  const p = await readParams(searchParams);
  const q = p("q"), from = p("from"), to = p("to");
  const P = schema.purchaseDocs;
  const docs = await db
    .select({ d: P, items: sql<number>`(select count(*) from purchase_doc_lines l where l.doc_id = ${P.id})::int` })
    .from(P)
    .where(and(eq(P.orgId, user.orgId), eq(P.kind, "SUP_INV"), from ? gte(P.date, from) : undefined, to ? lte(P.date, to) : undefined))
    .orderBy(desc(P.date), desc(P.no))
    .limit(1000);
  const rows = docs
    .filter(({ d }) => like(q, d.no, dmy(d.date), d.amount, d.supplierName, d.reference, d.currency, d.createdByName))
    .map(({ d, items }) => ({
      id: d.id, href: `/purchases/invoices/${d.id}`, status: d.status,
      cells: [d.no, dmy(d.date), money(d.amount), d.supplierName, d.reference, d.currency, String(items), d.createdByName, d.postedByName ?? ""],
    }));
  return (
    <>
      <PageHeader title="Supplier Invoices" subtitle="Receive stock from suppliers. Posting adds stock by batch and updates average cost and prices." />
      <ListControls dates placeholder="Search number, supplier, reference, amount" />
      <DocList
        noun="supplier invoice(s)"
        newHref="/purchases/invoices/new"
        deleteAction={deleteSupplierInvoices}
        cols={[{ label: "DocNumber" }, { label: "DocDate" }, { label: "DocAmt", num: true }, { label: "AcctName" }, { label: "Reference" }, { label: "Curr" }, { label: "Items", num: true }, { label: "DoneBy" }, { label: "PostedBy" }]}
        rows={rows}
      />
    </>
  );
}
