import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { balances } from "@/lib/balances";
import { SUPPLIER_CATEGORIES } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { like, readParams, type SearchParams } from "../_ui/params";
import { SupplierManager } from "./manager";

export const metadata: Metadata = { title: "Supplier Account Setup" };

export default async function SuppliersPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-supplier-setup");
  const p = await readParams(searchParams);
  const q = p("q"), cat = p("category");
  const all = await db.select().from(schema.suppliers).where(eq(schema.suppliers.orgId, user.orgId)).orderBy(asc(schema.suppliers.name));
  const bal = await balances(db, "supplier", user.orgId);
  const rows = all
    .filter((s) => (!cat || s.category === cat) && like(q, s.code, s.name, s.phone, s.email, s.town, s.category))
    .map((s) => ({ ...s, createdAt: undefined, balance: bal.get(s.id) ?? Number(s.openingBalance) }));
  return (
    <>
      <PageHeader title="Supplier Account Setup" subtitle="Suppliers, credit limits and balances. Balance is the opening balance plus posted invoices, less payments and goods returned." />
      <ListControls placeholder="Search ID, name, phone, email, town" selects={[{ name: "category", label: "Category", options: [{ value: "", label: "All categories" }, ...SUPPLIER_CATEGORIES.map((c) => ({ value: c, label: c }))] }]} />
      <SupplierManager rows={rows} total={all.length} />
    </>
  );
}
