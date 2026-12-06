import "server-only";
import { sql } from "drizzle-orm";
import type { Executor } from "@/db";
import { round2 } from "./format";

/**
 * Not-yet-due open amount per customer as at a date: posted credit invoices dated on or before the date whose
 * due date (date + term days) is on or after it, less cash tendered and receipts allocated (posted, dated ≤ asOf).
 */
export async function notDueByCustomer(ex: Executor, orgId: string, asOf: string) {
  const rows = await ex.execute<{ id: string; amt: string }>(sql`
    select customer_id as id, sum(greatest(0, d.amount - least(coalesce(d.tendered, 0), d.amount) -
      coalesce((select sum(a.amount) from allocations a join cash_transactions t on t.id = a.cash_tx_id
                where a.sales_doc_id = d.id and t.status = 'POSTED' and t.date <= ${asOf}), 0))) as amt
    from sales_docs d,
      lateral (select coalesce(nullif(substring(d.pay_term from '([0-9]+)[[:space:]]*[dD]ay'), '')::int, 0) as days) td
    where d.org_id = ${orgId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV') and d.customer_id is not null
      and d.date <= ${asOf} and td.days > 0 and d.date + td.days >= ${asOf}::date
    group by customer_id`);
  return new Map(rows.map((r) => [r.id, round2(Number(r.amt))]));
}

export type SalesLine = {
  doc_id: string; no: string; kind: string; date: string; time: string | null; customer_id: string | null; customer_name: string;
  category: string | null; rep: string; item_id: string; code: string; name: string; subgroup: string | null; pw: string; pack_size: number;
  qty: number; bonus: number; pieces: number; base: number; disc: number; net: number; vat: number; vat_pct: number; total: number; cost: number;
};

/**
 * Every line of posted cash/sales invoices and credit notes in a date range. Credit-note lines are negative
 * (rep taken from the source invoice). Cost = stored unit cost per piece (or the item's current cost) × pieces.
 */
export async function salesLines(ex: Executor, orgId: string, from: string, to: string): Promise<SalesLine[]> {
  const rows = await ex.execute<Record<string, string | null>>(sql`
    select d.id as doc_id, d.no, d.kind, d.date::text as date, d.time, d.customer_id, d.customer_name, c.category,
      case when d.kind = 'CREDIT_NOTE' then coalesce(nullif(src.sales_rep, ''), nullif(d.sales_rep, ''), '') else d.sales_rep end as rep,
      l.item_id, l.code, l.name, i.subgroup, l.pw, l.pack_size, l.qty, l.bonus, l.price, l.disc_pct, l.vat_pct,
      coalesce(l.unit_cost, nullif(i.avg_cost, 0), i.last_cost, 0) as unit_cost
    from sales_doc_lines l
      join sales_docs d on d.id = l.doc_id
      left join customers c on c.id = d.customer_id
      left join items i on i.id = l.item_id
      left join sales_doc_lines sl on sl.id = l.source_line_id
      left join sales_docs src on src.id = sl.doc_id
    where d.org_id = ${orgId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV','CREDIT_NOTE')
      and d.date between ${from} and ${to}
    order by d.date, d.no, l.line_no`);
  return rows.map((r) => {
    const sign = r.kind === "CREDIT_NOTE" ? -1 : 1;
    const qty = Number(r.qty), bonus = Number(r.bonus), price = Number(r.price), discPct = Number(r.disc_pct), vatPct = Number(r.vat_pct);
    const per = r.pw === "W" ? Number(r.pack_size) || 1 : 1;
    const base = price * qty, disc = (base * discPct) / 100, net = base - disc, vat = (net * vatPct) / 100;
    // Bonus pieces leave stock too, so they carry cost on invoices; credit notes return paid qty only.
    const pieces = (qty + (sign > 0 ? bonus : 0)) * per;
    return {
      doc_id: r.doc_id!, no: r.no!, kind: r.kind!, date: r.date!, time: r.time, customer_id: r.customer_id, customer_name: r.customer_name ?? "",
      category: r.category, rep: r.rep ?? "", item_id: r.item_id!, code: r.code ?? "", name: r.name ?? "", subgroup: r.subgroup,
      pw: r.pw ?? "W", pack_size: Number(r.pack_size), qty: sign * qty, bonus: sign * bonus, pieces: sign * pieces,
      base: sign * base, disc: sign * disc, net: sign * net, vat: sign * vat, vat_pct: vatPct, total: sign * (net + vat),
      cost: sign * pieces * Number(r.unit_cost),
    };
  });
}
