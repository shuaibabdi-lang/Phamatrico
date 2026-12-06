import { agg, bucketOf, buckets, pctChange, periodText, prevRange, QUICK, quickRange, salesLines, type SalesLine } from "@/lib/dashboard";
import { kshWhole, money, today } from "@/lib/format";
import { Donut, GroupedBars, HBars, Kpi } from "@/components/charts";
import { DashFilters } from "./filters";

const pctText = (c: number | null, label: string) => (c === null ? `No figures for ${label}` : `${c >= 0 ? "+" : ""}${c.toFixed(1)}% vs ${label}`);

export async function SalesTab({ orgId, sp }: { orgId: string; sp: Record<string, string | undefined> }) {
  const quick = sp.q ?? "today";
  let [from, to] = quick === "custom" && sp.from && sp.to ? [sp.from, sp.to] : quickRange(quick);
  if (from > to) [from, to] = [to, from];
  const prev = prevRange(from, to, quick);

  const all = await salesLines(orgId, prev.from < from ? prev.from : from, to);
  const pass = (l: SalesLine, skip?: "group" | "category" | "rep") =>
    (skip === "group" || !sp.group || l.group === sp.group) &&
    (skip === "category" || !sp.cat || l.category === sp.cat) &&
    (skip === "rep" || !sp.rep || l.rep === sp.rep);
  const inCur = all.filter((l) => l.date >= from && l.date <= to);
  const inPrev = all.filter((l) => l.date >= prev.from && l.date <= prev.to);
  const cur = agg(inCur.filter((l) => pass(l))), old = agg(inPrev.filter((l) => pass(l)));

  // Time buckets: by hour for one day, else day / month / year.
  const oneDay = from === to;
  const b = buckets(from, to);
  const labels = oneDay ? Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`) : b.list.map((x) => x.label);
  const sales = labels.map(() => 0), profit = labels.map(() => 0);
  let noTime = 0, noTimeP = 0;
  for (const l of inCur.filter((x) => pass(x))) {
    const i = oneDay ? l.hour : bucketOf(b.list, l.date);
    if (i === null) { noTime += l.s; noTimeP += l.p; continue; }
    if (i >= 0) { sales[i] += l.s; profit[i] += l.p; }
  }
  if (oneDay && noTime) { labels.push("No time"); sales.push(noTime); profit.push(noTimeP); }
  const cum = (arr: number[]) => arr.reduce<number[]>((a, v) => [...a, (a.at(-1) ?? 0) + v], []);

  const sumBy = (rows: SalesLine[], key: (l: SalesLine) => string) => {
    const m = new Map<string, { s: number; p: number; label: string }>();
    for (const l of rows) {
      const k = key(l);
      const e = m.get(k) ?? { s: 0, p: 0, label: l.customer };
      e.s += l.s; e.p += l.p; m.set(k, e);
    }
    return m;
  };
  const customers = [...sumBy(inCur.filter((l) => pass(l)), (l) => l.customerId).values()].sort((a, c) => c.s - a.s).slice(0, 5);
  const reps = [...sumBy(inCur.filter((l) => pass(l, "rep")), (l) => l.rep).entries()].map(([label, v]) => ({ label, value: v.s }));
  const cats = [...sumBy(inCur.filter((l) => pass(l, "category")), (l) => l.category).entries()].map(([label, v]) => ({ label, value: v.s })).filter((x) => x.value).sort((a, c) => c.value - a.value);
  const locs = [...sumBy(inCur.filter((l) => pass(l, "group") && l.location !== "Walk-in / Unregistered"), (l) => l.location).entries()].sort((a, c) => c[1].s - a[1].s);

  const uniq = (f: (l: SalesLine) => string) => [...new Set(all.map(f))].sort().map((v) => ({ value: v, label: v }));
  const margin = cur.s ? (cur.p / cur.s) * 100 : 0, oldMargin = old.s ? (old.p / old.s) * 100 : 0;

  return (
    <div className="space-y-5">
      <DashFilters
        quick={quick} from={from} to={to} quickOptions={QUICK.map(([value, label]) => ({ value, label }))}
        selects={[
          { name: "group", label: "Customer group", value: sp.group ?? "", options: uniq((l) => l.group) },
          { name: "cat", label: "Category", value: sp.cat ?? "", options: uniq((l) => l.category) },
          { name: "rep", label: "Salesperson", value: sp.rep ?? "", options: uniq((l) => l.rep) },
        ]}
      />
      <p className="text-sm text-muted">📅 {periodText(from, to)} · compared with {prev.label} ({periodText(prev.from, prev.to)})</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total sales" value={kshWhole(cur.s)} change={pctChange(cur.s, old.s)} changeText={pctText(pctChange(cur.s, old.s), prev.label)} spark={cum(sales)} />
        <Kpi label="Total profit" value={kshWhole(cur.p)} change={pctChange(cur.p, old.p)} changeText={pctText(pctChange(cur.p, old.p), prev.label)} spark={cum(profit)} />
        <Kpi label="Profit margin" value={`${margin.toFixed(2)}%`} change={margin - oldMargin} changeText={`${margin - oldMargin >= 0 ? "+" : ""}${(margin - oldMargin).toFixed(1)} pts vs ${prev.label}`} />
        <Kpi label="Total orders" value={cur.n.toLocaleString()} change={pctChange(cur.n, old.n)} changeText={pctText(pctChange(cur.n, old.n), prev.label)} />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card card-pad xl:col-span-2">
          <h2 className="h2 mb-3">Sales vs profit <span className="text-xs font-normal text-muted">by {oneDay ? "hour" : b.unit}</span></h2>
          <GroupedBars labels={labels} series={[{ name: "Sales", color: "var(--series-1)", values: sales }, { name: "Profit", color: "var(--series-3)", values: profit }]} empty="No sales in this period." />
          {oneDay && noTime !== 0 && <p className="mt-2 text-xs text-muted">KSh {money(noTime)} of sales was posted without a time, so it is shown in the No time bar.</p>}
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-4">Top customers</h2>
          <HBars rows={customers.map((c) => ({ label: c.label, value: c.s, note: cur.s ? `${((c.s / cur.s) * 100).toFixed(1)}%` : undefined }))} empty="No customer sales in this period." />
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-4">Sales by salesperson</h2>
          <Donut slices={reps} centerLabel="Total sales" empty="No sales in this period." />
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-4">Sales by category</h2>
          <HBars rows={cats} color="var(--series-3)" empty="No item sales yet." />
        </section>
        <section className="card overflow-hidden">
          <h2 className="h2 px-5 pt-5">Sales and profit by customer location</h2>
          <table className="tbl mt-3">
            <thead><tr><th>Location</th><th className="num">Sales</th><th className="num">Profit</th></tr></thead>
            <tbody>
              {locs.map(([loc, v]) => <tr key={loc}><td>{loc}</td><td className="num">{money(v.s)}</td><td className="num">{money(v.p)}</td></tr>)}
              {!locs.length && <tr><td colSpan={3} className="py-6 text-center text-muted">No sales yet</td></tr>}
              {locs.length > 0 && <tr className="font-bold"><td>Grand total</td><td className="num">{money(locs.reduce((a, [, v]) => a + v.s, 0))}</td><td className="num">{money(locs.reduce((a, [, v]) => a + v.p, 0))}</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
      <details className="card card-pad">
        <summary className="cursor-pointer text-sm font-semibold">Show the chart as a table</summary>
        <table className="tbl mt-3">
          <thead><tr><th>{oneDay ? "Hour" : "Period"}</th><th className="num">Sales</th><th className="num">Profit</th></tr></thead>
          <tbody>{labels.map((l, i) => (sales[i] || profit[i]) ? <tr key={l}><td>{l}</td><td className="num">{money(sales[i])}</td><td className="num">{money(profit[i])}</td></tr> : null)}</tbody>
        </table>
      </details>
      <p className="text-xs text-muted">Sales are after discount, excluding VAT, less posted credit notes. Profit uses the cost recorded when stock left (including bonus units). Today is {today()}.</p>
    </div>
  );
}
