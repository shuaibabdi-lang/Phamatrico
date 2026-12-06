import type { Metadata } from "next";
import { and, asc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { balances } from "@/lib/balances";
import { dmy, money, prettyDate, round2, today } from "@/lib/format";
import { PageHeader, Stat } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { CsvButton } from "@/components/csv";
import { like, readParams, type SearchParams } from "../_ui/params";

export const metadata: Metadata = { title: "Purchases Reports" };

const REPORTS = [
  { value: "", label: "Purchases & payments by supplier" },
  { value: "register", label: "Purchases register" },
  { value: "cheques", label: "Post-dated cheques" },
];

export default async function PurchasesReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-purchases-reports");
  const p = await readParams(searchParams);
  const from = p("from", today()), to = p("to", today()), sup = p("supplier"), report = p("report"), q = p("q");
  const P = schema.purchaseDocs, T = schema.cashTransactions;
  const suppliers = await db.select({ id: schema.suppliers.id, code: schema.suppliers.code, name: schema.suppliers.name })
    .from(schema.suppliers).where(eq(schema.suppliers.orgId, user.orgId)).orderBy(asc(schema.suppliers.name));

  const bad = from > to;
  const docs = bad ? [] : await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.status, "POSTED"), gte(P.date, from), lte(P.date, to),
    sup ? eq(P.supplierId, sup) : undefined)).orderBy(asc(P.date), asc(P.no)).then((r) => r.filter((d) => like(q, d.no, d.supplierName, d.reference)));
  const pays = bad ? [] : await db.select().from(T).where(and(eq(T.orgId, user.orgId), eq(T.kind, "PAYMENT"), eq(T.status, "POSTED"), gte(T.date, from), lte(T.date, to),
    sup ? eq(T.supplierId, sup) : sql`${T.supplierId} is not null`));
  const owed = await balances(db, "supplier", user.orgId, to);

  type Agg = { id: string; name: string; invoices: number; purchases: number; returns: number; payments: number; unpaid: number };
  const agg = new Map<string, Agg>();
  const get = (id: string, name: string) => agg.get(id) ?? agg.set(id, { id, name, invoices: 0, purchases: 0, returns: 0, payments: 0, unpaid: owed.get(id) ?? 0 }).get(id)!;
  for (const d of docs) {
    if (!d.supplierId) continue;
    const a = get(d.supplierId, d.supplierName);
    if (d.kind === "SUP_INV") { a.invoices++; a.purchases += d.amount; } else a.returns += d.amount;
  }
  for (const t of pays) get(t.supplierId!, t.name).payments += t.amount;
  for (const s of suppliers) if ((!sup || s.id === sup) && Math.abs(owed.get(s.id) ?? 0) >= 0.005) get(s.id, s.name);
  const rows = [...agg.values()].filter((r) => like(q, r.name)).sort((a, b) => (b.purchases - b.returns) - (a.purchases - a.returns) || b.unpaid - a.unpaid || a.name.localeCompare(b.name));
  const tot = rows.reduce((t, r) => ({ invoices: t.invoices + r.invoices, purchases: t.purchases + r.purchases, returns: t.returns + r.returns, payments: t.payments + r.payments, unpaid: t.unpaid + r.unpaid }),
    { invoices: 0, purchases: 0, returns: 0, payments: 0, unpaid: 0 });

  const cheques = report === "cheques"
    ? await db.select().from(T).where(and(eq(T.orgId, user.orgId), eq(T.kind, "PAYMENT"), eq(T.method, "Cheque"),
      gt(sql`coalesce(${T.chequeDate}, ${T.date})`, today()), sup ? eq(T.supplierId, sup) : undefined)).then((r) => r.filter((c) => like(q, c.no, c.name, c.reference, c.accountNo)))
    : [];
  const clears = (t: (typeof cheques)[number]) => t.chequeDate ?? t.date;
  const byDay = new Map<string, typeof cheques>();
  for (const c of [...cheques].sort((a, b) => clears(a).localeCompare(clears(b)))) (byDay.get(clears(c)) ?? byDay.set(clears(c), []).get(clears(c))!).push(c);

  let header: string[] = [], csv: (string | number)[][] = [];
  if (report === "register") {
    header = ["Date", "Doc No", "Type", "Supplier", "Reference", "Amount"];
    csv = docs.map((d) => [d.date, d.no, d.kind === "SUP_INV" ? "Invoice" : "Goods returned", d.supplierName, d.reference, (d.kind === "SUP_INV" ? d.amount : -d.amount).toFixed(2)]);
  } else if (report === "cheques") {
    header = ["Clears", "Doc No", "Supplier", "Cheque no.", "Reference", "Amount", "Status"];
    csv = [...byDay.values()].flat().map((c) => [clears(c), c.no, c.name, c.accountNo, c.reference, c.amount.toFixed(2), c.status === "POSTED" ? "Posted" : "Not posted"]);
  } else {
    header = ["Supplier", "Invoices", "Purchases", "Returns", "Net Purchases", "Payments", "Unpaid"];
    csv = rows.map((r) => [r.name, r.invoices, r.purchases.toFixed(2), r.returns.toFixed(2), (r.purchases - r.returns).toFixed(2), r.payments.toFixed(2), r.unpaid.toFixed(2)]);
  }

  return (
    <>
      <PageHeader title="Purchases Reports" subtitle={report === "cheques" ? "Supplier cheques that clear after today, whatever the period." : `Posted documents from ${dmy(from)} to ${dmy(to)}. Unpaid is the supplier balance at the end date.`}
        actions={<CsvButton filename={`purchases-${report || "by-supplier"}-${from}-${to}.csv`} header={header} rows={csv} />} />
      <ListControls dates placeholder="Search supplier, document no or reference" selects={[
        { name: "report", label: "Report", options: REPORTS },
        { name: "supplier", label: "Supplier", options: [{ value: "", label: "All suppliers" }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))] },
      ]} />
      {bad && <p className="msg-error mb-3" role="alert">Start date must be on or before the end date.</p>}

      {!report && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <Stat label="Invoices received" value={tot.invoices} />
            <Stat label="Total purchases (net of returns)" value={money(round2(tot.purchases - tot.returns))} />
            <Stat label="Payments made" value={money(round2(tot.payments))} />
            <Stat label="Unpaid to suppliers" value={money(round2(tot.unpaid))} tone={tot.unpaid > 0 ? "bad" : "neutral"} />
          </div>
          <div className="card overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Supplier</th><th className="num">Invoices</th><th className="num">Purchases</th><th className="num">Returns</th><th className="num">Net Purchases</th><th className="num">Payments</th><th className="num">Unpaid</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-muted">No supplier activity in this period</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id}><td>{r.name}</td><td className="num">{r.invoices}</td><td className="num">{money(r.purchases)}</td><td className="num">{money(r.returns)}</td>
                    <td className="num font-semibold">{money(round2(r.purchases - r.returns))}</td><td className="num">{money(r.payments)}</td><td className="num">{money(r.unpaid)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr className="font-semibold"><td className="px-3 py-2">Grand Total</td><td className="num px-3">{tot.invoices}</td><td className="num px-3">{money(round2(tot.purchases))}</td>
                <td className="num px-3">{money(round2(tot.returns))}</td><td className="num px-3">{money(round2(tot.purchases - tot.returns))}</td>
                <td className="num px-3">{money(round2(tot.payments))}</td><td className="num px-3">{money(round2(tot.unpaid))}</td></tr></tfoot>
            </table>
          </div>
        </>
      )}

      {report === "register" && (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Doc No</th><th>Type</th><th>Supplier</th><th>Reference</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {docs.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted">No posted purchases in this period</td></tr>}
              {docs.map((d) => (
                <tr key={d.id}><td>{dmy(d.date)}</td>
                  <td className="font-mono"><a className="link" href={d.kind === "SUP_INV" ? `/purchases/invoices/${d.id}` : `/purchases/returns/${d.id}`}>{d.no}</a></td>
                  <td>{d.kind === "SUP_INV" ? "Invoice" : "Goods returned"}</td><td>{d.supplierName}</td><td>{d.reference}</td>
                  <td className="num">{money(d.kind === "SUP_INV" ? d.amount : -d.amount)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td colSpan={5} className="px-3 py-2">Net purchases</td><td className="num px-3">{money(round2(tot.purchases - tot.returns))}</td></tr></tfoot>
          </table>
        </div>
      )}

      {report === "cheques" && (
        <div className="space-y-3">
          {byDay.size === 0 && <div className="card card-pad text-center text-muted">No post-dated cheques.</div>}
          {[...byDay.entries()].map(([day, list]) => (
            <div key={day} className="card overflow-x-auto">
              <div className="flex justify-between border-b border-line px-4 py-2 text-sm font-semibold">
                <span>Clears {prettyDate(day)} · {list.length} cheque(s)</span><span>{money(round2(list.reduce((s, c) => s + c.amount, 0)))}</span>
              </div>
              <table className="tbl"><tbody>
                {list.map((c) => (
                  <tr key={c.id}><td className="font-mono"><a className="link" href={`/cashbook/payments/${c.id}`}>{c.no}</a></td><td>{c.name}</td><td>{c.accountNo}</td><td>{c.reference}</td>
                    <td>{c.status === "POSTED" ? "" : <span className="text-xs text-danger">not posted</span>}</td><td className="num">{money(c.amount)}</td></tr>
                ))}
              </tbody></table>
            </div>
          ))}
          {byDay.size > 0 && <p className="text-sm font-semibold">{cheques.length} cheque(s) · {money(round2(cheques.reduce((s, c) => s + c.amount, 0)))}</p>}
        </div>
      )}
    </>
  );
}
