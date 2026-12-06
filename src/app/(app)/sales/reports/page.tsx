import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { CUSTOMER_CATEGORIES, dmy, firstOfMonth, money, num, round2, round4, today } from "@/lib/format";
import { salesLines, type SalesLine } from "@/lib/sales-reports";
import { CsvButton } from "@/components/csv";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Sales Reports" };

const TABS = [
  ["invoice", "Sales by Invoice"], ["item", "Sales by Item"], ["customer", "Sales by Customer"], ["rep", "Sales by Rep vs Target"],
  ["cn", "Credit Notes Register"], ["quotes", "Quotation Conversion"], ["vat", "VAT on Sales"],
] as const;
type Tab = (typeof TABS)[number][0];
type SP = { tab?: string; from?: string; to?: string; category?: string; rep?: string; type?: string; q?: string };
type Cell = string | number;
type Col = { h: string; num?: boolean; money?: boolean };

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
const pct = (p: number, s: number) => (s ? round2((p / s) * 100) : 0);
const KIND: Record<string, string> = { CASH_INV: "Cash", SALES_INV: "Sales", CREDIT_NOTE: "Credit note" };

function group<T>(rows: SalesLine[], key: (l: SalesLine) => string, init: (l: SalesLine) => T, add: (acc: T, l: SalesLine) => void) {
  const m = new Map<string, T>();
  for (const l of rows) { const k = key(l); if (!m.has(k)) m.set(k, init(l)); add(m.get(k)!, l); }
  return [...m.values()];
}

export default async function SalesReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePage("s-reports");
  const sp = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "invoice") as Tab;
  const from = isDate(sp.from) ? sp.from! : firstOfMonth();
  const to = isDate(sp.to) ? sp.to! : today();
  const q = (sp.q ?? "").trim().toLowerCase();
  const reps = (await db.execute<{ name: string; target: string }>(sql`select name, target from sales_reps where org_id = ${user.orgId} order by lower(name)`)).map((r) => ({ name: r.name, target: Number(r.target) }));

  const all = from <= to ? await salesLines(db, user.orgId, from, to) : [];
  const lines = all.filter((l) =>
    (!sp.category || l.category === sp.category) && (!sp.rep || l.rep === sp.rep) &&
    (!sp.type || l.kind === sp.type) &&
    (!q || [l.no, l.customer_name, l.code, l.name].some((f) => f.toLowerCase().includes(q))));

  let cols: Col[] = [];
  let rows: Cell[][] = [];
  let note = "Posted documents only. Sales are excluding VAT, after discount. Credit notes count as negative sales.";

  if (tab === "invoice") {
    cols = [{ h: "No" }, { h: "Date" }, { h: "Type" }, { h: "Customer" }, { h: "Rep" }, { h: "Excl", money: true }, { h: "Disc", money: true }, { h: "VAT", money: true }, { h: "Total", money: true }, { h: "Cost", money: true }, { h: "Profit", money: true }, { h: "Margin %", num: true }];
    rows = group(lines, (l) => l.doc_id, (l) => ({ l, base: 0, disc: 0, net: 0, vat: 0, total: 0, cost: 0 }), (a, l) => { a.base += l.base; a.disc += l.disc; a.net += l.net; a.vat += l.vat; a.total += l.total; a.cost += l.cost; })
      .map((a) => [a.l.no, dmy(a.l.date), KIND[a.l.kind], a.l.customer_name, a.l.rep, a.net, a.disc, a.vat, a.total, a.cost, a.net - a.cost, pct(a.net - a.cost, a.net)]);
  } else if (tab === "item") {
    cols = [{ h: "Code" }, { h: "Name" }, { h: "Sub-group" }, { h: "Qty (pieces)", num: true }, { h: "Sales excl", money: true }, { h: "Cost", money: true }, { h: "Profit", money: true }, { h: "Margin %", num: true }];
    rows = group(lines, (l) => l.item_id, (l) => ({ l, pcs: 0, net: 0, cost: 0 }), (a, l) => { a.pcs += l.pieces; a.net += l.net; a.cost += l.cost; })
      .sort((a, b) => b.net - a.net)
      .map((a) => [a.l.code, a.l.name, a.l.subgroup ?? "Unlinked item", round4(a.pcs), a.net, a.cost, a.net - a.cost, pct(a.net - a.cost, a.net)]);
  } else if (tab === "customer") {
    cols = [{ h: "Name" }, { h: "Category" }, { h: "Invoices", num: true }, { h: "Sales", money: true }, { h: "Credit notes", money: true }, { h: "Net", money: true }, { h: "Profit", money: true }];
    rows = group(lines, (l) => l.customer_id ?? l.customer_name, (l) => ({ l, docs: new Set<string>(), sales: 0, cn: 0, cost: 0 }), (a, l) => {
      if (l.kind === "CREDIT_NOTE") a.cn += -l.net; else { a.sales += l.net; a.docs.add(l.doc_id); }
      a.cost += l.cost;
    }).sort((a, b) => (b.sales - b.cn) - (a.sales - a.cn))
      .map((a) => [a.l.customer_name, a.l.category ?? "Walk-in / Unregistered", a.docs.size, a.sales, a.cn, a.sales - a.cn, a.sales - a.cn - a.cost]);
  } else if (tab === "rep") {
    note = "Sales by representative in the period, against each representative's monthly target. Credit notes reduce the rep of the original invoice.";
    cols = [{ h: "Rep" }, { h: "Monthly target", money: true }, { h: "Sales", money: true }, { h: "Profit", money: true }, { h: "% of target", num: true }];
    const by = group(lines, (l) => l.rep || "Unassigned", (l) => ({ rep: l.rep || "Unassigned", net: 0, cost: 0 }), (a, l) => { a.net += l.net; a.cost += l.cost; });
    const names = [...new Set([...reps.map((r) => r.name), ...by.map((b) => b.rep)])];
    rows = names.map((n) => {
      const b = by.find((x) => x.rep === n); const target = reps.find((r) => r.name === n)?.target ?? 0;
      return [n, target, b?.net ?? 0, (b?.net ?? 0) - (b?.cost ?? 0), target ? pct(b?.net ?? 0, target) : ""] as Cell[];
    });
  } else if (tab === "cn") {
    note = "Posted credit notes in the period. Amounts are shown as returned values.";
    cols = [{ h: "CN No" }, { h: "Date" }, { h: "Customer" }, { h: "Item" }, { h: "Qty", num: true }, { h: "Net", money: true }, { h: "VAT", money: true }, { h: "Total", money: true }, { h: "Cost", money: true }];
    rows = lines.filter((l) => l.kind === "CREDIT_NOTE").map((l) => [l.no, dmy(l.date), l.customer_name, `${l.code} ${l.name}`, `${num(-l.qty)} ${l.pw}`, -l.net, -l.vat, -l.total, -l.cost]);
  } else if (tab === "vat") {
    cols = [{ h: "VAT rate %", num: true }, { h: "Lines", num: true }, { h: "Excl", money: true }, { h: "VAT", money: true }, { h: "Total", money: true }];
    rows = group(lines, (l) => String(l.vat_pct), (l) => ({ r: l.vat_pct, n: 0, net: 0, vat: 0 }), (a, l) => { a.n++; a.net += l.net; a.vat += l.vat; })
      .sort((a, b) => a.r - b.r).map((a) => [a.r, a.n, a.net, a.vat, a.net + a.vat]);
  } else if (tab === "quotes") {
    note = "Quotations dated in the period. Invoiced counts posted cash and sales invoices created from the quotation, in the quotation's units.";
    cols = [{ h: "Quote" }, { h: "Date" }, { h: "Customer" }, { h: "Item" }, { h: "Quoted qty", num: true }, { h: "Invoiced (Done)", num: true }, { h: "Pending", num: true }, { h: "Status" }];
    const qr = await db.execute<{ no: string; date: string; customer_name: string; code: string; name: string; pw: string; qty: string; per: string; done_pcs: string; status: string }>(sql`
      select d.no, d.date::text as date, d.customer_name, l.code, l.name, l.pw, l.qty, d.status,
        case when l.pw = 'W' then greatest(l.pack_size, 1) else 1 end as per,
        coalesce((select sum(il.qty * case when il.pw = 'W' then greatest(il.pack_size, 1) else 1 end)
          from sales_doc_lines il join sales_docs i on i.id = il.doc_id
          where i.source_doc_id = d.id and i.status = 'POSTED' and i.kind in ('CASH_INV','SALES_INV') and il.item_id = l.item_id), 0) as done_pcs
      from sales_docs d join sales_doc_lines l on l.doc_id = d.id
      where d.org_id = ${user.orgId} and d.kind = 'QUOTE' and d.date between ${from} and ${to}
      order by d.date desc, d.no desc, l.line_no`);
    rows = qr.filter((r) => !q || [r.no, r.customer_name, r.code, r.name].some((f) => f.toLowerCase().includes(q))).map((r) => {
      const qty = Number(r.qty), done = round4(Number(r.done_pcs) / Number(r.per));
      return [r.no, dmy(r.date), r.customer_name, `${r.code} ${r.name}`, `${num(qty)} ${r.pw}`, `${num(done)} ${r.pw}`, `${num(Math.max(0, round4(qty - done)))} ${r.pw}`, r.status === "POSTED" ? "Posted" : "Draft"];
    });
  }

  const totals = cols.map((c, i) => (c.money ? rows.reduce((s, r) => s + (Number(r[i]) || 0), 0) : null));
  const fmt = (c: Col, v: Cell) => (c.money ? money(Number(v)) : typeof v === "number" ? num(v, 2) : v);
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/sales/reports?${p}`;
  };

  return (
    <>
      <PageHeader title="Sales Reports" subtitle={`${from} to ${to}. ${note}`}
        actions={<CsvButton filename={`sales-${tab}-${from}-to-${to}.csv`} header={cols.map((c) => c.h)} rows={rows.map((r) => r.map((v, i) => (cols[i].money ? Number(v).toFixed(2) : v)))} />} />
      <nav className="no-print mb-3 flex flex-wrap gap-1">
        {TABS.map(([k, label]) => <Link key={k} href={qs({ tab: k })} className={`btn btn-sm ${k === tab ? "btn-primary" : ""}`}>{label}</Link>)}
      </nav>
      <form className="no-print mb-3 flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="tab" value={tab} />
        <label className="text-xs text-muted">From<input type="date" name="from" defaultValue={from} className="input mt-1 w-40" /></label>
        <label className="text-xs text-muted">To<input type="date" name="to" defaultValue={to} className="input mt-1 w-40" /></label>
        <label className="text-xs text-muted">Search<input name="q" defaultValue={sp.q} className="input mt-1 w-48" placeholder="Doc, customer or item" /></label>
        <label className="text-xs text-muted">Category
          <select name="category" defaultValue={sp.category ?? ""} className="input mt-1 w-auto"><option value="">All</option>{CUSTOMER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="text-xs text-muted">Sales rep
          <select name="rep" defaultValue={sp.rep ?? ""} className="input mt-1 w-auto"><option value="">All</option>{reps.map((r) => <option key={r.name}>{r.name}</option>)}</select>
        </label>
        <label className="text-xs text-muted">Document
          <select name="type" defaultValue={sp.type ?? ""} className="input mt-1 w-auto"><option value="">All</option><option value="CASH_INV">Cash invoices</option><option value="SALES_INV">Sales invoices</option><option value="CREDIT_NOTE">Credit notes</option></select>
        </label>
        <button className="btn btn-primary">Apply</button>
      </form>
      {from > to && <div className="msg-error mb-3">Start date must be on or before the end date.</div>}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>{cols.map((c) => <th key={c.h} className={c.num || c.money ? "num" : ""}>{c.h}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={cols.length} className="py-10 text-center text-muted">No posted sales in this period.</td></tr>}
            {rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={cols[j].num || cols[j].money ? "num" : ""}>{fmt(cols[j], v)}</td>)}</tr>)}
          </tbody>
          {rows.length > 0 && totals.some((t) => t != null) && (
            <tfoot><tr className="font-semibold">{totals.map((t, i) => <td key={i} className={`px-3 py-2 ${t != null ? "num" : ""}`}>{i === 0 ? `Total (${rows.length})` : t != null ? money(t) : ""}</td>)}</tr></tfoot>
          )}
        </table>
      </div>
    </>
  );
}
