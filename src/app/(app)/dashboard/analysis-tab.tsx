import { agg, expenseRows, pctChange, periodText, prevRange, purchaseRows, QUICK, quickRange, salesLines } from "@/lib/dashboard";
import { kshWhole, money } from "@/lib/format";
import { HBars, Kpi } from "@/components/charts";
import { DashFilters } from "./filters";

const pctText = (c: number | null, label: string) => (c === null ? `No figures for ${label}` : `${c >= 0 ? "+" : ""}${c.toFixed(1)}% vs ${label}`);

export async function AnalysisTab({ orgId, sp }: { orgId: string; sp: Record<string, string | undefined> }) {
  const quick = sp.q ?? "month";
  let [from, to] = quick === "custom" && sp.from && sp.to ? [sp.from, sp.to] : quickRange(quick);
  if (from > to) [from, to] = [to, from];
  const prev = prevRange(from, to, quick);
  const start = prev.from < from ? prev.from : from;

  const [lines, purch, exps] = await Promise.all([salesLines(orgId, start, to), purchaseRows(orgId, to), expenseRows(orgId, start, to)]);
  const within = <T extends { date: string }>(rows: T[], a: string, b: string) => rows.filter((r) => r.date >= a && r.date <= b);
  const sum = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);

  const figures = (a: string, b: string) => {
    const s = agg(within(lines, a, b));
    const purchases = sum(within(purch, a, b));
    const expenses = sum(within(exps, a, b));
    return { sales: s.s, cogs: s.s - s.p, gross: s.p, expenses, net: s.p - expenses, purchases, orders: s.n };
  };
  const cur = figures(from, to), old = figures(prev.from, prev.to);
  const gm = cur.sales ? (cur.gross / cur.sales) * 100 : 0;
  const nm = cur.sales ? (cur.net / cur.sales) * 100 : 0;
  const noCost = within(lines, from, to).filter((l) => l.noCost).length;

  const verdict = !cur.sales && !cur.expenses
    ? { tone: "msg-info", text: "No posted sales or expenses in this period yet." }
    : cur.net > 0
      ? { tone: "msg-ok", text: `Profitable: after expenses the business kept KSh ${money(cur.net)} (${nm.toFixed(1)}% of sales).` }
      : { tone: "msg-error", text: `Loss: expenses exceeded gross profit by KSh ${money(-cur.net)}.` };

  const byAcc = new Map<string, number>();
  for (const e of within(exps, from, to)) byAcc.set(e.account, (byAcc.get(e.account) ?? 0) + e.amount);
  const accounts = [...byAcc.entries()].map(([label, value]) => ({ label, value, note: cur.expenses ? `${((value / cur.expenses) * 100).toFixed(1)}%` : undefined })).sort((a, b) => b.value - a.value);

  const supMap = new Map<string, { name: string; amount: number; docs: number }>();
  for (const r of within(purch, from, to)) {
    const e = supMap.get(r.partyId) ?? { name: r.party, amount: 0, docs: 0 };
    e.amount += r.amount; if (r.kind === "SUP_INV") e.docs++; supMap.set(r.partyId, e);
  }
  const sups = [...supMap.values()].sort((a, b) => b.amount - a.amount);

  const pl: [string, number, number, boolean?][] = [
    ["Sales (excl. VAT, less credit notes)", cur.sales, old.sales],
    ["Cost of goods sold", -cur.cogs, -old.cogs],
    ["Gross profit", cur.gross, old.gross, true],
    ["Expenses", -cur.expenses, -old.expenses],
    ["Net profit", cur.net, old.net, true],
  ];

  return (
    <div className="space-y-5">
      <DashFilters quick={quick} from={from} to={to} quickOptions={QUICK.map(([value, label]) => ({ value, label }))} />
      <p className="text-sm text-muted">📅 {periodText(from, to)} · compared with {prev.label} ({periodText(prev.from, prev.to)})</p>
      <div className={verdict.tone}>{verdict.text}</div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi label="Sales" value={kshWhole(cur.sales)} change={pctChange(cur.sales, old.sales)} changeText={pctText(pctChange(cur.sales, old.sales), prev.label)} />
        <Kpi label="Gross profit" value={kshWhole(cur.gross)} change={pctChange(cur.gross, old.gross)} changeText={`${gm.toFixed(1)}% margin · ${pctText(pctChange(cur.gross, old.gross), prev.label)}`} />
        <Kpi label="Expenses" value={kshWhole(cur.expenses)} change={pctChange(cur.expenses, old.expenses)} goodWhen="down" changeText={pctText(pctChange(cur.expenses, old.expenses), prev.label)} />
        <Kpi label="Net profit" value={kshWhole(cur.net)} change={pctChange(cur.net, old.net)} changeText={`${nm.toFixed(1)}% of sales · ${pctText(pctChange(cur.net, old.net), prev.label)}`} />
        <Kpi label="Purchases" value={kshWhole(cur.purchases)} change={pctChange(cur.purchases, old.purchases)} changeText={pctText(pctChange(cur.purchases, old.purchases), prev.label)} neutral />
        <Kpi label="Orders" value={cur.orders.toLocaleString()} change={pctChange(cur.orders, old.orders)} changeText={`Average KSh ${money(cur.orders ? cur.sales / cur.orders : 0)} · ${pctText(pctChange(cur.orders, old.orders), prev.label)}`} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <h2 className="h2 px-5 pt-5">Profit and loss</h2>
          <table className="tbl mt-3">
            <thead><tr><th>Line</th><th className="num">This period</th><th className="num">{prev.label}</th><th className="num">Change</th></tr></thead>
            <tbody>
              {pl.map(([label, a, b, bold]) => {
                const c = pctChange(a, b);
                return <tr key={label} className={bold ? "font-bold" : ""}><td>{label}</td><td className="num">{money(a)}</td><td className="num">{money(b)}</td><td className="num text-muted">{c === null ? "—" : `${c >= 0 ? "+" : ""}${c.toFixed(1)}%`}</td></tr>;
              })}
            </tbody>
          </table>
          {noCost > 0 && <p className="px-5 py-3 text-xs text-warn">{noCost} sold line{noCost === 1 ? " has" : "s have"} no recorded cost, so gross profit may be overstated.</p>}
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-4">Expenses by account</h2>
          <HBars rows={accounts} color="var(--series-2)" empty="No posted expenses in this period." />
        </section>
      </div>
      <section className="card overflow-hidden">
        <h2 className="h2 px-5 pt-5">Purchases by supplier</h2>
        <table className="tbl mt-3">
          <thead><tr><th>Supplier</th><th className="num">Invoices</th><th className="num">Net purchases</th><th className="num">Share</th></tr></thead>
          <tbody>
            {sups.map((s) => <tr key={s.name}><td>{s.name}</td><td className="num">{s.docs}</td><td className="num">{money(s.amount)}</td><td className="num">{cur.purchases ? `${((s.amount / cur.purchases) * 100).toFixed(1)}%` : "—"}</td></tr>)}
            {!sups.length && <tr><td colSpan={4} className="py-6 text-center text-muted">No purchases in this period</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
