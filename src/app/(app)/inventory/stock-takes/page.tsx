import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { can, requirePage } from "@/lib/auth";
import { dmy, today } from "@/lib/format";
import { PageHeader, StatusBadge } from "@/components/ui";
import { NewTake } from "./new-take";

export const metadata: Metadata = { title: "Stock Take Manager" };

export default async function StockTakesPage() {
  const user = await requirePage("st-mgr");
  const t = schema.stockTakes;
  const rows = await db.select({
    t,
    lines: sql<number>`(select count(*) from stock_take_lines l where l.stock_take_id = ${t.id})`.mapWith(Number),
    counted: sql<number>`(select count(*) from stock_take_lines l where l.stock_take_id = ${t.id} and l.counted_qty is not null)`.mapWith(Number),
  }).from(t).where(eq(t.orgId, user.orgId)).orderBy(desc(t.createdAt));
  return (
    <>
      <PageHeader title="Stock Take Manager" subtitle="Start a count, follow progress, review variances and post the adjustments to stock." />
      <NewTake today={today()} />
      <div className="card overflow-hidden"><div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>No</th><th>Date</th><th>Description</th><th>Scope</th><th className="num">Lines</th><th className="num">Counted</th><th>Status</th><th>Started by</th><th>Posted by</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-muted">No stock takes yet. Start one above.</td></tr>}
            {rows.map(({ t: r, lines, counted }) => (
              <tr key={r.id}>
                <td><Link className="link font-mono" href={`/inventory/stock-takes/${r.id}`}>{r.no}</Link></td>
                <td>{dmy(r.date)}</td><td>{r.description}</td><td>{r.subgroup ?? "All items"}</td>
                <td className="num">{lines}</td><td className="num">{counted}</td><td><StatusBadge status={r.status} /></td>
                <td>{r.createdByName}</td><td>{r.postedByName ?? ""}</td>
                <td className="whitespace-nowrap">
                  <Link className="btn btn-sm" href={`/inventory/stock-takes/${r.id}`}>Variances</Link>{" "}
                  {r.status === "COUNTING" && can(user, "st-entry") && <Link className="btn btn-sm" href={`/inventory/stock-entry?take=${r.id}`}>Count</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></div>
    </>
  );
}
