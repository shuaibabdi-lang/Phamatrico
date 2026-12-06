import type { Metadata } from "next";
import { and, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { readParams, type SearchParams } from "../_ui/params";
import { StockManager } from "./manager";

export const metadata: Metadata = { title: "Stock Manager" };

export default async function StockManagerPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("stock-mgr");
  const p = await readParams(searchParams);
  const q = p("q").trim(), status = p("status") || "active";
  const it = schema.items, t = `%${q}%`;
  const rows = await db.select().from(it).where(and(
    eq(it.orgId, user.orgId),
    status === "active" ? eq(it.blocked, false) : status === "blocked" ? eq(it.blocked, true) : undefined,
    q ? or(ilike(it.code, t), ilike(it.description, t), ilike(it.subgroup, t)) : undefined,
  ));
  rows.sort((a, b) => a.description.localeCompare(b.description, undefined, { numeric: true, sensitivity: "base" }));
  const label = status === "active" ? "Active Items" : status === "blocked" ? "Blocked Items" : "All Items";
  return (
    <>
      <PageHeader title="Stock Manager: Pricing Mode" subtitle={<>Branch: <b>MAIN</b> · Status: <b>{label}</b></>} />
      <ListControls placeholder="Search code, name or subgroup" selects={[{ name: "status", label: "Status", options: [
        { value: "", label: "Active Items" }, { value: "blocked", label: "Blocked Items" }, { value: "all", label: "All Items" }] }]} />
      <StockManager key={`${q}|${status}`} rows={rows.map((r) => ({ ...r, createdAt: undefined, packSize: Number(r.packSize) || 1 }))} canEditItems />
    </>
  );
}
