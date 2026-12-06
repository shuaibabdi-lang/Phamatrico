import Link from "next/link";
import { and, count, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SalesKind } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { today } from "@/lib/format";
import { MODULES } from "@/lib/sales-core";
import { ListControls } from "@/components/list-controls";
import { PageHeader, Pager } from "@/components/ui";
import { DocTable } from "./list-table";

export type ListSearch = { q?: string; from?: string; to?: string; page?: string; status?: string; all?: string };

/** Server-rendered list of one sales document type. Opens on today unless a range is given. */
export async function DocList({ kind, searchParams }: { kind: SalesKind; searchParams: Promise<ListSearch> }) {
  const conf = MODULES[kind];
  const user = await requirePage(conf.perm);
  const sp = await searchParams;
  const open = sp.q || sp.all;
  const from = sp.from ?? (open ? undefined : today());
  const to = sp.to ?? (open ? undefined : today());
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 20;
  const D = schema.salesDocs;
  const t = `%${(sp.q ?? "").trim()}%`;
  const where = and(
    eq(D.orgId, user.orgId), eq(D.kind, kind),
    from ? gte(D.date, from) : undefined, to ? lte(D.date, to) : undefined,
    sp.status === "DRAFT" || sp.status === "POSTED" ? eq(D.status, sp.status) : undefined,
    sp.q?.trim() ? or(ilike(D.no, t), ilike(D.customerName, t), ilike(D.reference, t), ilike(D.createdByName, t), sql`${D.amount}::text ilike ${t}`) : undefined,
  );
  const [{ n }] = await db.select({ n: count() }).from(D).where(where);
  const rows = await db
    .select({
      d: D,
      code: schema.customers.code,
      items: sql<number>`(select count(*)::int from sales_doc_lines l where l.doc_id = ${D.id})`,
      sources: sql<string>`(select string_agg(distinct s.no, ', ') from sales_doc_lines l join sales_doc_lines sl on sl.id = l.source_line_id join sales_docs s on s.id = sl.doc_id where l.doc_id = ${D.id})`,
    })
    .from(D).leftJoin(schema.customers, eq(schema.customers.id, D.customerId))
    .where(where).orderBy(desc(D.date), desc(D.no)).limit(size).offset((page - 1) * size);
  const [{ total }] = await db.select({ total: sql<string>`coalesce(sum(${D.amount}), 0)` }).from(D).where(where);

  return (
    <div>
      <PageHeader
        title={conf.listTitle}
        subtitle={<>{from || to ? `Showing ${from ?? "the first"} to ${to ?? "the last"}.` : "All dates."}{" "}<Link className="link" href={sp.all ? conf.route : `${conf.route}?all=1`}>{sp.all ? "Today only" : "All dates"}</Link></>}
        actions={<Link href={`${conf.route}/new`} className="btn btn-primary">+ New {conf.title}</Link>}
      />
      <ListControls dates placeholder="Search number, customer, reference, user or amount"
        selects={[{ name: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "DRAFT", label: "Open (draft)" }, { value: "POSTED", label: "Posted" }] }]} />
      <DocTable
        kind={kind}
        rows={rows.map((r) => ({
          id: r.d.id, no: r.d.no, date: r.d.date, amount: r.d.amount, acct: r.code ?? "", name: r.d.customerName,
          ref: kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? r.sources ?? "" : r.d.reference, items: r.items, printed: r.d.printed,
          status: r.d.status, doneBy: r.d.createdByName,
        }))}
        footer={<div className="flex flex-wrap items-center justify-between gap-3">
          <span><b>{rows.length}</b> displayed out of <b>{n}</b> · Total {Number(total).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
          <Pager page={page} size={size} total={n} params={{ q: sp.q, from: sp.from, to: sp.to, status: sp.status, all: sp.all }} path={conf.route} />
        </div>}
      />
    </div>
  );
}
