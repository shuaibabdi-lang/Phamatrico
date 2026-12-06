import type { Metadata } from "next";
import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { dmy, expiryText, money, wp } from "@/lib/format";
import { PageHeader, Stat } from "@/components/ui";
import { CsvButton } from "@/components/csv";
import { deadStockRows, expiryRows, onHandRows, priceListRows } from "@/lib/inventory-reports";
import { readParams, type SearchParams } from "../_ui/params";

export const metadata: Metadata = { title: "Inventory Reports" };

const REPORTS = [["price", "Price List"], ["expiry", "Stock to Expiry"], ["dead", "Dead Stock"], ["onhand", "Stock on Hand Valuation"]];
const WINDOWS = [["expired", "Expired only"], ["0", "Expiring this month"], ["3", "Within 3 months"], ["6", "Within 6 months"], ["12", "Within 12 months"], ["all", "All batches"]];
const DEAD_DAYS = ["30", "60", "90", "180", "365"];

type Table = { head: string[]; num: number[]; rows: (string | number)[][]; file: string };

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("inv-reports");
  const p = await readParams(searchParams);
  const report = REPORTS.some(([k]) => k === p("report")) ? p("report") : "price";
  const status = p("status") || "active", q = p("q").trim(), win = p("window") || "6", days = DEAD_DAYS.includes(p("days")) ? p("days") : "90";

  let table: Table, summary: React.ReactNode = null, extra: React.ReactNode = null;
  if (report === "price") {
    const rows = await priceListRows(user.orgId, status, q);
    table = { file: "price-list.csv", head: ["ItemCode", "Item Name", "PkSz", "WsalePrc", "MinPrice", "VAT"], num: [2, 3, 4],
      rows: rows.map((r) => [r.code, r.name, r.pack, money(r.wsale), money(r.min), r.tax]) };
    const qs = (price: string) => `/print/inventory/price-list?${new URLSearchParams({ price, status, q })}`;
    extra = (
      <div className="flex gap-2">
        <Link className="btn btn-sm" href={qs("min")} target="_blank">Print minimum price list</Link>
        <Link className="btn btn-sm" href={qs("wholesale")} target="_blank">Print wholesale price list</Link>
      </div>
    );
  } else if (report === "expiry") {
    const months = win === "all" ? null : win === "expired" ? -1 : Number(win);
    const rows = await expiryRows(user.orgId, months);
    const expired = rows.filter((r) => r.days < 0), soon = rows.filter((r) => r.days >= 0);
    const sum = (a: typeof rows) => a.reduce((s, r) => s + r.value, 0);
    summary = (
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Batches" value={String(rows.length)} />
        <Stat label="Expired value" value={money(sum(expired))} />
        <Stat label="Expiring value" value={money(sum(soon))} />
      </div>
    );
    table = { file: "stock-to-expiry.csv", head: ["ItemCode", "Item Name", "Batch", "Expiry", "Status", "Qty", "Value at cost"], num: [5, 6],
      rows: rows.map((r) => [r.code, r.name, r.batch, expiryText(r.expiry), r.days < 0 ? "Expired" : `${r.days} days left`, wp(r.qty, r.pack), money(r.value)]) };
  } else if (report === "dead") {
    const rows = await deadStockRows(user.orgId, Number(days));
    summary = (
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Stat label="Items" value={String(rows.length)} />
        <Stat label="Value at cost" value={money(rows.reduce((s, r) => s + r.value, 0))} />
      </div>
    );
    table = { file: "dead-stock.csv", head: ["ItemCode", "Item Name", "Qty", "Value at cost", "Last sale", "Last movement"], num: [2, 3],
      rows: rows.map((r) => [r.code, r.name, wp(r.qty, r.pack), money(r.value), r.lastSale ? dmy(r.lastSale) : "Never", dmy(r.lastMove)]) };
  } else {
    const rows = await onHandRows(user.orgId, q);
    summary = (
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Stat label="Items in stock" value={String(rows.length)} />
        <Stat label="Stock value at average cost" value={money(rows.reduce((s, r) => s + r.value, 0))} />
      </div>
    );
    table = { file: "stock-on-hand.csv", head: ["ItemCode", "Item Name", "PkSz", "Qty", "Avg cost / pack", "Value"], num: [2, 3, 4, 5],
      rows: rows.map((r) => [r.code, r.name, r.pack, wp(r.qty, r.pack), money(r.avgPack), money(r.value)]) };
  }

  const sel = "input w-auto";
  return (
    <>
      <PageHeader title="Inventory Reports" subtitle={REPORTS.find(([k]) => k === report)?.[1]} />
      <form className="card card-pad mb-4 flex flex-wrap items-end gap-3" method="get">
        <label className="text-xs text-muted">Report
          <select name="report" defaultValue={report} className={`${sel} mt-1 block`}>{REPORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {report === "price" && (
          <label className="text-xs text-muted">Status
            <select name="status" defaultValue={status} className={`${sel} mt-1 block`}>
              <option value="active">Active</option><option value="blocked">Blocked</option><option value="all">All</option>
            </select>
          </label>
        )}
        {report === "expiry" && (
          <label className="text-xs text-muted">Window
            <select name="window" defaultValue={win} className={`${sel} mt-1 block`}>{WINDOWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        )}
        {report === "dead" && (
          <label className="text-xs text-muted">No sale for
            <select name="days" defaultValue={days} className={`${sel} mt-1 block`}>{DEAD_DAYS.map((d) => <option key={d} value={d}>{d} days</option>)}</select>
          </label>
        )}
        {(report === "price" || report === "onhand") && (
          <label className="text-xs text-muted">Search
            <input name="q" defaultValue={q} placeholder="Code or name" className="input mt-1 block w-56" />
          </label>
        )}
        <button className="btn btn-primary" type="submit">Show</button>
        <div className="ml-auto flex flex-wrap gap-2">{extra}<CsvButton filename={table.file} header={table.head} rows={table.rows.map((r) => r.map(String))} /></div>
      </form>
      {summary}
      <div className="card overflow-hidden"><div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr>{table.head.map((h, i) => <th key={h} className={table.num.includes(i) ? "num" : ""}>{h}</th>)}</tr></thead>
          <tbody>
            {table.rows.length === 0 && <tr><td colSpan={table.head.length} className="py-6 text-center text-muted">No records to display</td></tr>}
            {table.rows.map((r, i) => (
              <tr key={i}>{r.map((c, j) => <td key={j} className={table.num.includes(j) ? "num" : j === 0 ? "font-mono" : ""}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div></div>
    </>
  );
}
