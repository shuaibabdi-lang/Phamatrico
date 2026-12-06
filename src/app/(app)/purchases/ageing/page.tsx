import type { Metadata } from "next";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { ageingAll } from "@/lib/balances";
import { dmy, money, round2, SUPPLIER_CATEGORIES, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { CsvButton } from "@/components/csv";
import { like, readParams, type SearchParams } from "../_ui/params";
import { UrlField } from "../_ui/url-field";

export const metadata: Metadata = { title: "Supplier Ageing" };

const BOXES = ["Current Month", "1 Month", "2 Months", "3+ Months"];

export default async function SupplierAgeingPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-supplier-ageing");
  const p = await readParams(searchParams);
  const asOf = p("asof", today()), q = p("q"), cat = p("category"), st = p("status"), hideZero = p("zero") === "1";
  const all = (await ageingAll(db, "supplier", user.orgId, asOf))
    .filter((r) => like(q, r.party.code, r.party.name))
    .filter((r) => !cat || r.party.category === cat)
    .filter((r) => !st || (st === "blocked" ? r.party.blocked : !r.party.blocked))
    .filter((r) => !hideZero || Math.abs(r.balance) >= 0.005)
    .sort((a, b) => a.party.code.localeCompare(b.party.code));
  const tot = all.reduce((t, r) => ({ b: [0, 1, 2, 3].map((i) => t.b[i] + r.ageing[i]), bal: t.bal + r.balance }), { b: [0, 0, 0, 0], bal: 0 });
  const header = ["Supplier ID", "Supplier Name", "Category", ...BOXES, "Balance"];
  const csv = all.map((r) => [r.party.code, r.party.name, r.party.category, ...r.ageing.map((x) => x.toFixed(2)), r.balance.toFixed(2)]);
  return (
    <>
      <PageHeader title="Supplier Ageing" subtitle={`What we owe each supplier as at ${dmy(asOf)}, aged by calendar month of the invoice. Payments and returns settle the oldest debt first.`}
        actions={<CsvButton filename={`supplier-ageing-${asOf}.csv`} header={header} rows={csv} />} />
      <ListControls placeholder="Search supplier ID or name"
        selects={[
          { name: "category", label: "Category", options: [{ value: "", label: "All categories" }, ...SUPPLIER_CATEGORIES.map((c) => ({ value: c, label: c }))] },
          { name: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "blocked", label: "Blocked" }] },
        ]}>
        <UrlField name="asof" label="As at" fallback={asOf} />
        <UrlField name="zero" label="Hide zero balances" type="checkbox" />
      </ListControls>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Supplier ID</th><th>Supplier Name</th><th>Category</th>{BOXES.map((b) => <th key={b} className="num">{b}</th>)}<th className="num">Balance</th></tr></thead>
          <tbody>
            {all.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-muted">No suppliers match your filters.</td></tr>}
            {all.map((r) => (
              <tr key={r.party.id}>
                <td className="font-mono"><a className="link" href={`/purchases/statement?supplier=${r.party.id}&end=${asOf}`}>{r.party.code}</a></td>
                <td>{r.party.name}{r.party.blocked && <span className="ml-2 text-xs text-danger">Blocked</span>}</td><td>{r.party.category}</td>
                {r.ageing.map((x, i) => <td key={i} className="num">{money(x)}</td>)}
                <td className="num font-semibold">{money(r.balance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="font-semibold"><td colSpan={3} className="px-3 py-2">Total ({all.length} suppliers)</td>
            {tot.b.map((x, i) => <td key={i} className="num px-3">{money(round2(x))}</td>)}<td className="num px-3">{money(round2(tot.bal))}</td></tr></tfoot>
        </table>
      </div>
    </>
  );
}
