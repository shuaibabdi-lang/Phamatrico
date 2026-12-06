import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { balances } from "@/lib/balances";
import { CUSTOMER_CATEGORIES } from "@/lib/format";
import { ListControls } from "@/components/list-controls";
import { PageHeader, Pager } from "@/components/ui";
import { CustomerManager } from "./manager";

export const metadata: Metadata = { title: "Customer Account Setup" };

type SP = { q?: string; category?: string; status?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePage("s-cust-setup");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const all = await db.select().from(schema.customers).where(eq(schema.customers.orgId, user.orgId)).orderBy(asc(schema.customers.name));
  const bal = await balances(db, "customer", user.orgId);
  const filtered = all.filter((c) =>
    (!sp.category || c.category === sp.category) &&
    (sp.status !== "active" || !c.blocked) && (sp.status !== "blocked" || c.blocked) &&
    (!q || [c.code, c.name, c.phone, c.category, c.email, c.town, c.county].some((f) => f.toLowerCase().includes(q))));
  const size = 50;
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = filtered.slice((page - 1) * size, page * size).map((c) => ({
    id: c.id, code: c.code, name: c.name, email: c.email, phone: c.phone, county: c.county, town: c.town, category: c.category,
    creditLimit: c.creditLimit, payTerm: c.payTerm, pin: c.pin, blocked: c.blocked, registered: c.registered,
    customerType: c.customerType, balance: bal.get(c.id) ?? Number(c.openingBalance),
  }));
  return (
    <>
      <PageHeader title="Customer Account Setup" subtitle="Customers, credit limits and payment terms. Balance is the opening balance plus posted invoices and debit journals, less cash tendered, receipts, credit notes and credit journals." />
      <ListControls placeholder="Search ID, name, phone, category" selects={[
        { name: "category", label: "Category", options: [{ value: "", label: "All categories" }, ...CUSTOMER_CATEGORIES.map((c) => ({ value: c, label: c }))] },
        { name: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "blocked", label: "Blocked" }] },
      ]} />
      <CustomerManager rows={rows} shown={filtered.length} total={all.length}
        pager={<Pager page={page} size={size} total={filtered.length} params={{ q: sp.q, category: sp.category, status: sp.status }} path="/sales/customers" />} />
    </>
  );
}
