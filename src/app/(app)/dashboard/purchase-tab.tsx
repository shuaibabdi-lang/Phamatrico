import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { balances } from "@/lib/balances";
import { bucketOf, buckets, paymentRows, pctChange, periodText, postDatedCheques, prevRange, purchaseRows, QUICK, quickRange } from "@/lib/dashboard";
import { dmy, kshWhole, money } from "@/lib/format";
import { GroupedBars, HBars, Kpi } from "@/components/charts";
import { DashFilters } from "./filters";

const pctText = (c: number | null, label: string) => (c === null ? `No figures for ${label}` : `${c >= 0 ? "+" : ""}${c.toFixed(1)}% vs ${label}`);

export async function PurchaseTab({ orgId, sp }: { orgId: string; sp: Record<string, string | undefined> }) {
  const quick = sp.q ?? "month";
  let [from, to] = quick === "custom" && sp.from && sp.to ? [sp.from, sp.to] : quickRange(quick);
  if (from > to) [from, to] = [to, from];
  const prev = prevRange(from, to, quick);
  const sup = sp.sup ?? "";

  const [purch, pays, cheques, bal, suppliers] = await Promise.all([
    purchaseRows(orgId, to),
    paymentRows(orgId, to),
    postDatedCheques(orgId),
    balances(db, "supplier", orgId, to),
    db.select({ id: schema.suppliers.id, name: schema.suppliers.name }).from(schema.suppliers).where(eq(schema.suppliers.orgId, orgId)),
  ]);
  const bySup = (r: { partyId: string }) => !sup || r.partyId === sup;
  const posted = pays.filter((p) => p.status === "POSTED");
  const sum = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);
  const inRange = <T extends { date: string }>(rows: T[], a: string, b: string) => rows.filter((r) => r.date >= a && r.date <= b);

  const curP = sum(inRange(purch, from, to).filter(bySup)), oldP = sum(inRange(purch, prev.from, prev.to).filter(bySup));
  const curPay = sum(inRange(posted, from, to).filter(bySup)), oldPay = sum(inRange(posted, prev.from, prev.to).filter(bySup));
  const owed = sup ? bal.get(sup) ?? 0 : [...bal.values()].reduce((a, v) => a + v, 0);
  const pdc = cheques.filter((c) => !sup || pays.some((p) => p.ref === c.ref && p.partyId === sup));
  const pdcTotal = sum(pdc);

  const b = buckets(from, to);
  const labels = b.list.map((x) => x.label);
  const pv = labels.map(() => 0), payv = labels.map(() => 0);
  for (const r of inRange(purch, from, to).filter(bySup)) { const i = bucketOf(b.list, r.date); if (i >= 0) pv[i] += r.amount; }
  for (const r of inRange(posted, from, to).filter(bySup)) { const i = bucketOf(b.list, r.date); if (i >= 0) payv[i] += r.amount; }

  // Per-supplier table: purchases and payments in the period, balance at the end.
  const names = new Map(suppliers.map((s) => [s.id, s.name]));
  const table = new Map<string, { name: string; p: number; pay: number; bal: number }>();
  const row = (id: string, name: string) => {
    const e = table.get(id) ?? { name: names.get(id) ?? name, p: 0, pay: 0, bal: bal.get(id) ?? 0 };
    table.set(id, e); return e;
  };
  for (const r of inRange(purch, from, to)) row(r.partyId, r.party).p += r.amount;
  for (const r of inRange(posted, from, to)) row(r.partyId, r.party).pay += r.amount;
  for (const [id, v] of bal) if (v && names.has(id)) row(id, names.get(id)!);
  const rows = [...table.entries()].filter(([id]) => !sup || id === sup).sort((a, c) => c[1].p - a[1].p);
  const top = rows.filter(([, v]) => v.p > 0).slice(0, 5).map(([, v]) => ({ label: v.name, value: v.p, note: curP ? `${((v.p / curP) * 100).toFixed(1)}%` : undefined }));

  return (
    <div className="space-y-5">
      <DashFilters
        quick={quick} from={from} to={to} quickOptions={QUICK.map(([value, label]) => ({ value, label }))}
        selects={[{ name: "sup", label: "Supplier", value: sup, options: suppliers.map((s) => ({ value: s.id, label: s.name })).sort((a, c) => a.label.localeCompare(c.label)) }]}
      />
      <p className="text-sm text-muted">📅 {periodText(from, to)} · compared with {prev.label} ({periodText(prev.from, prev.to)})</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total purchases" value={kshWhole(curP)} change={pctChange(curP, oldP)} changeText={pctText(pctChange(curP, oldP), prev.label)} neutral />
        <Kpi label="Payments made" value={kshWhole(curPay)} change={pctChange(curPay, oldPay)} changeText={pctText(pctChange(curPay, oldPay), prev.label)} neutral />
        <Kpi label="Owed to suppliers" value={kshWhole(owed)} change={null} changeText={`Balance at ${dmy(to)}`} neutral />
        <Kpi label="Post-dated cheques" value={kshWhole(pdcTotal)} change={null} changeText={`${pdc.length} cheque${pdc.length === 1 ? "" : "s"} still to clear`} neutral />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card card-pad xl:col-span-2">
          <h2 className="h2 mb-3">Purchases vs payments <span className="text-xs font-normal text-muted">by {b.unit}</span></h2>
          <GroupedBars labels={labels} series={[{ name: "Purchases", color: "var(--series-1)", values: pv }, { name: "Payments", color: "var(--series-2)", values: payv }]} empty="No purchases or payments in this period." />
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-4">Top suppliers</h2>
          <HBars rows={top} empty="No purchases in this period." />
        </section>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card overflow-hidden xl:col-span-2">
          <h2 className="h2 px-5 pt-5">By supplier</h2>
          <div className="max-h-[420px] overflow-auto">
            <table className="tbl mt-3">
              <thead><tr><th>Supplier</th><th className="num">Purchases</th><th className="num">Payments</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {rows.map(([id, v]) => <tr key={id}><td>{v.name}</td><td className="num">{money(v.p)}</td><td className="num">{money(v.pay)}</td><td className="num">{money(v.bal)}</td></tr>)}
                {!rows.length && <tr><td colSpan={4} className="py-6 text-center text-muted">No supplier activity</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card overflow-hidden">
          <h2 className="h2 px-5 pt-5">Post-dated cheques</h2>
          <table className="tbl mt-3">
            <thead><tr><th>Clears</th><th>Supplier</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {pdc.map((c, i) => <tr key={i}><td>{dmy(c.clears)}</td><td>{c.party}<div className="text-xs text-muted">{c.ref}{c.status !== "POSTED" && " · draft"}</div></td><td className="num">{money(c.amount)}</td></tr>)}
              {!pdc.length && <tr><td colSpan={3} className="py-6 text-center text-muted">No cheques waiting to clear</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
      <details className="card card-pad">
        <summary className="cursor-pointer text-sm font-semibold">Show the chart as a table</summary>
        <table className="tbl mt-3">
          <thead><tr><th>Period</th><th className="num">Purchases</th><th className="num">Payments</th></tr></thead>
          <tbody>{labels.map((l, i) => (pv[i] || payv[i]) ? <tr key={l}><td>{l}</td><td className="num">{money(pv[i])}</td><td className="num">{money(payv[i])}</td></tr> : null)}</tbody>
        </table>
      </details>
      <p className="text-xs text-muted">Purchases are posted supplier invoices less posted goods returned. Payments are posted supplier payments.</p>
    </div>
  );
}
