import type { Metadata } from "next";
import { and, asc, eq, gt, ilike, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { readParams, type SearchParams } from "../_ui/params";
import { FormulaForm } from "./form";

export const metadata: Metadata = { title: "Price Formula" };

export default async function PriceFormulaPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("price-formula");
  const f = (await getCompany(user.orgId)).priceFormula;
  const p = await readParams(searchParams);
  const q = p("q").trim(), t = `%${q}%`, it = schema.items;
  const rows = await db.select().from(it).where(and(
    eq(it.orgId, user.orgId), eq(it.blocked, false), or(gt(it.lastCost, 0), gt(it.avgCost, 0)),
    q ? or(ilike(it.code, t), ilike(it.description, t)) : undefined,
  )).orderBy(asc(it.code)).limit(500);
  return (
    <>
      <PageHeader title="Price Formula" subtitle="Minimum, wholesale and maximum prices are worked out from the item cost. They are re-applied on every stock receipt." />
      <FormulaForm formula={f} />
      <ListControls placeholder="Search code or name" />
      <div className="card overflow-hidden"><div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>ItemCode</th><th>ItemName</th><th className="num">Last cost</th><th className="num">Avg cost</th><th className="num">Cost basis</th><th className="num">Min price</th><th className="num">Wsale price</th><th className="num">Max price</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-muted">No items to show.</td></tr>}
            {rows.map((r) => {
              const pk = Number(r.packSize) || 1;
              const base = (f.basis === "last" ? r.lastCost : r.avgCost || r.lastCost) * pk;
              return (
                <tr key={r.id}>
                  <td className="font-mono">{r.code}</td><td>{r.description}</td>
                  <td className="num">{money(r.lastCost * pk)}</td><td className="num">{money(r.avgCost * pk)}</td><td className="num">{money(base)}</td>
                  <td className="num">{money(r.minPrice)}</td><td className="num">{money(r.wholesalePrice)}</td><td className="num">{money(r.maxPrice)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line px-4 py-2 text-sm text-muted">{rows.length}{rows.length === 500 ? "+" : ""} item(s) with a cost. Prices are per pack.</div>
      </div>
    </>
  );
}
