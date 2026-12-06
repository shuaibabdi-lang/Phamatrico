import type { Metadata } from "next";
import Link from "next/link";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { ageingAll } from "@/lib/balances";
import { CUSTOMER_CATEGORIES, money, round2, today } from "@/lib/format";
import { notDueByCustomer } from "@/lib/sales-reports";
import { CsvButton } from "@/components/csv";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Customer Ageing" };

type SP = { asOf?: string; status?: string; category?: string; type?: string; hideZero?: string; q?: string };

export default async function AgeingPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePage("s-ageing");
  const sp = await searchParams;
  const asOf = /^\d{4}-\d{2}-\d{2}$/.test(sp.asOf ?? "") ? sp.asOf! : today();
  const hideZero = sp.hideZero !== "0";
  const q = (sp.q ?? "").trim().toLowerCase();
  const [all, notDue] = await Promise.all([ageingAll(db, "customer", user.orgId, asOf), notDueByCustomer(db, user.orgId, asOf)]);
  type Cust = typeof schema.customers.$inferSelect;
  const rows = all
    .map((a) => ({ ...a, party: a.party as Cust }))
    .filter(({ party: c, balance }) =>
      (!sp.category || c.category === sp.category) && (!sp.type || c.customerType === sp.type) &&
      (sp.status !== "active" || !c.blocked) && (sp.status !== "blocked" || c.blocked) &&
      (!hideZero || Math.abs(balance) >= 0.005) && (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)))
    .sort((a, b) => a.party.name.localeCompare(b.party.name))
    .map(({ party: c, balance, ageing }) => ({
      id: c.id, code: c.code, name: c.name, category: c.category, limit: Number(c.creditLimit), payTerm: c.payTerm, blocked: c.blocked, balance, ageing,
      overdue: round2(Math.max(0, balance - Number(c.openingBalance) - (notDue.get(c.id) ?? 0))),
      available: round2(Number(c.creditLimit) - balance),
    }));
  const tot = rows.reduce((t, r) => ({
    balance: t.balance + r.balance, a: t.a.map((v, i) => v + r.ageing[i]), overdue: t.overdue + r.overdue,
  }), { balance: 0, a: [0, 0, 0, 0], overdue: 0 });
  const header = ["Code", "Name", "Category", "Credit Limit", "Pay Term", "Balance", "Current Month", "1 Month", "2 Months", "3+ Months", "Overdue", "Available Credit"];
  const csv = rows.map((r) => [r.code, r.name, r.category, r.limit.toFixed(2), r.payTerm, r.balance.toFixed(2), ...r.ageing.map((v) => v.toFixed(2)), r.overdue.toFixed(2), r.available.toFixed(2)]);

  return (
    <>
      <PageHeader title="Customer Ageing" subtitle={`Balances as at ${asOf}, aged by calendar month. Payments settle the oldest debt first, so what remains sits on the newest invoices. Overdue is the balance past its payment terms.`}
        actions={<CsvButton filename={`customer-ageing-${asOf}.csv`} header={header} rows={csv} />} />
      <form className="no-print mb-3 flex flex-wrap items-end gap-2" method="get">
        <label className="text-xs text-muted">As at<input type="date" name="asOf" defaultValue={asOf} className="input mt-1 w-40" /></label>
        <label className="text-xs text-muted">Search<input name="q" defaultValue={sp.q} className="input mt-1 w-56" placeholder="Code or name" /></label>
        <label className="text-xs text-muted">Status
          <select name="status" defaultValue={sp.status ?? ""} className="input mt-1 w-auto"><option value="">All</option><option value="active">Active</option><option value="blocked">Blocked</option></select>
        </label>
        <label className="text-xs text-muted">Category
          <select name="category" defaultValue={sp.category ?? ""} className="input mt-1 w-auto"><option value="">All categories</option>{CUSTOMER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="text-xs text-muted">Type
          <select name="type" defaultValue={sp.type ?? ""} className="input mt-1 w-auto"><option value="">All</option><option value="cash">Cash customers</option><option value="sales">Credit customers</option></select>
        </label>
        <label className="text-xs text-muted">Zero balances
          <select name="hideZero" defaultValue={hideZero ? "1" : "0"} className="input mt-1 w-auto"><option value="1">Hide</option><option value="0">Show</option></select>
        </label>
        <button className="btn btn-primary">Apply</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th>Code</th><th>Name</th><th>Category</th><th className="num">Credit Limit</th><th>Pay Term</th><th className="num">Balance</th>
            <th className="num">Current Month</th><th className="num">1 Month</th><th className="num">2 Months</th><th className="num">3+ Months</th>
            <th className="num">Overdue</th><th className="num">Available Credit</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={12} className="py-10 text-center text-muted">No customer balances as at this date.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono text-xs"><Link className="link" href={`/sales/statement?customer=${r.id}&end=${asOf}`}>{r.code}</Link></td>
                <td>{r.name}{r.blocked && <span className="badge ml-2">Blocked</span>}</td><td className="text-xs">{r.category}</td>
                <td className="num">{money(r.limit)}</td><td className="text-xs">{r.payTerm}</td><td className="num font-semibold">{money(r.balance)}</td>
                {r.ageing.map((v, i) => <td key={i} className="num">{money(v)}</td>)}
                <td className={`num ${r.overdue > 0 ? "font-semibold text-danger" : ""}`}>{money(r.overdue)}</td>
                <td className={`num ${r.available < 0 ? "text-danger" : ""}`}>{money(r.available)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="font-semibold">
            <td colSpan={5} className="px-3 py-2">Total ({rows.length} customers)</td><td className="num px-3">{money(tot.balance)}</td>
            {tot.a.map((v, i) => <td key={i} className="num px-3">{money(v)}</td>)}<td className="num px-3">{money(tot.overdue)}</td><td />
          </tr></tfoot>
        </table>
      </div>
    </>
  );
}
