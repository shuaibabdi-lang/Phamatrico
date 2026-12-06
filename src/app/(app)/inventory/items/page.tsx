import type { Metadata } from "next";
import { and, asc, count, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { SUBGROUPS } from "@/lib/format";
import { PageHeader, Pager } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { pageOf, readParams, sizeOf, type SearchParams } from "../_ui/params";
import { ItemsManager } from "./manager";

export const metadata: Metadata = { title: "Inventory Setup" };

export default async function ItemsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("inv-setup");
  const p = await readParams(searchParams);
  const q = p("q").trim(), sub = p("subgroup"), page = pageOf(p("page")), size = sizeOf(p("size"));
  const it = schema.items;
  const t = `%${q}%`;
  const where = and(eq(it.orgId, user.orgId), sub ? eq(it.subgroup, sub) : undefined,
    q ? or(ilike(it.code, t), ilike(it.description, t), ilike(it.subgroup, t)) : undefined);
  const [{ n }] = await db.select({ n: count() }).from(it).where(where);
  const [{ all }] = await db.select({ all: count() }).from(it).where(eq(it.orgId, user.orgId));
  const rows = await db.select().from(it).where(where).orderBy(asc(it.description)).limit(size).offset((page - 1) * size);
  return (
    <>
      <PageHeader title="Inventory Items" subtitle="Item master: pack sizes, prices per pack and costs. Stock is counted in pieces." />
      <ListControls
        placeholder="Search code, name or subgroup"
        selects={[
          { name: "subgroup", label: "SubGroup", options: [{ value: "", label: "All subgroups" }, ...SUBGROUPS.map((s) => ({ value: s, label: s }))] },
          { name: "size", label: "Rows", options: ["20", "10", "50", "100"].map((s) => ({ value: s === "20" ? "" : s, label: s })) },
        ]}
      />
      <ItemsManager
        rows={rows.map((r) => ({ ...r, createdAt: undefined, packSize: Number(r.packSize) }))}
        summary={<><b>{rows.length}</b> items displayed out of <b>{all.toLocaleString()}</b> items</>}
        pager={<Pager page={page} size={size} total={n} path="/inventory/items" params={{ q, subgroup: sub, size: p("size") }} />}
      />
    </>
  );
}
