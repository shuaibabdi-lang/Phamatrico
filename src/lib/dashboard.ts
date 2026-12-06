import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { addDays, daysBetween, firstOfMonth, prettyDate, round2, today } from "./format";

/* ---------- Ranges ---------- */

export const QUICK = [
  ["custom", "Custom"], ["today", "Today"], ["yesterday", "Yesterday"], ["7", "Last 7 days"], ["week", "This week"],
  ["lastw", "Last week"], ["30", "Last 30 days"], ["month", "This month"], ["lastm", "Last month"], ["year", "This year"],
  ["lasty", "Last year"],
] as const;

const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d, lastDayOfMonth(y, m))).padStart(2, "0")}`;

export function quickRange(q: string, t = today()): [string, string] {
  const [y, m] = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
  switch (q) {
    case "yesterday": return [addDays(t, -1), addDays(t, -1)];
    case "7": return [addDays(t, -6), t];
    case "week": return [addDays(t, -dow(t)), t];
    case "lastw": { const mon = addDays(t, -dow(t) - 7); return [mon, addDays(mon, 6)]; }
    case "30": return [addDays(t, -29), t];
    case "month": return [firstOfMonth(t), t];
    case "lastm": { const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return [ymd(py, pm, 1), ymd(py, pm, 31)]; }
    case "year": return [`${y}-01-01`, t];
    case "lasty": return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    default: return [t, t];
  }
}

/** The comparison period: previous day, week, month or year where the range is one of those, else the same length before. */
export function prevRange(a: string, b: string, quick: string): { from: string; to: string; label: string } {
  const len = daysBetween(a, b) + 1;
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  if (len === 1) return { from: addDays(a, -1), to: addDays(a, -1), label: a === today() ? "yesterday" : "the previous day" };
  if (["week", "lastw", "7"].includes(quick) || (quick === "custom" && (len === 7 || (dow(a) === 0 && len < 7)))) {
    return { from: addDays(a, -7), to: addDays(b, -7), label: "the previous week" };
  }
  if (["month", "lastm"].includes(quick) || (quick === "custom" && ad === 1 && ay === by && am === bm)) {
    const py = am === 1 ? ay - 1 : ay, pm = am === 1 ? 12 : am - 1;
    return { from: ymd(py, pm, 1), to: ymd(py, pm, quick === "lastm" ? 31 : bd), label: quick === "lastm" ? "the month before" : "last month (same days)" };
  }
  if (["year", "lasty"].includes(quick) || (quick === "custom" && a.endsWith("-01-01") && ay === by)) {
    return { from: `${ay - 1}-01-01`, to: ymd(by - 1, bm, bd), label: quick === "lasty" ? "the year before" : "last year (same days)" };
  }
  return { from: addDays(a, -len), to: addDays(a, -1), label: "the previous period" };
}

export const pctChange = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : cur ? null : 0);

/* ---------- Buckets for time charts ---------- */

export type Bucket = { key: string; label: string; from: string; to: string };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function buckets(a: string, b: string): { unit: "day" | "month" | "year"; list: Bucket[] } {
  const len = daysBetween(a, b) + 1;
  const list: Bucket[] = [];
  if (len <= 62) {
    for (let d = a; d <= b; d = addDays(d, 1)) list.push({ key: d, label: `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`, from: d, to: d });
    return { unit: "day", list };
  }
  const multiYear = a.slice(0, 4) !== b.slice(0, 4);
  if (len <= 731) {
    let y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7));
    for (;;) {
      const from = ymd(y, m, 1) < a ? a : ymd(y, m, 1);
      const end = ymd(y, m, 31) > b ? b : ymd(y, m, 31);
      list.push({ key: from.slice(0, 7), label: MON[m - 1] + (multiYear ? ` ${String(y).slice(2)}` : ""), from, to: end });
      if (end >= b) break;
      m++; if (m > 12) { m = 1; y++; }
    }
    return { unit: "month", list };
  }
  for (let y = Number(a.slice(0, 4)); y <= Number(b.slice(0, 4)); y++) {
    list.push({ key: String(y), label: String(y), from: `${y}-01-01` < a ? a : `${y}-01-01`, to: `${y}-12-31` > b ? b : `${y}-12-31` });
  }
  return { unit: "year", list };
}
export const bucketOf = (list: Bucket[], date: string) => list.findIndex((x) => date >= x.from && date <= x.to);

export const periodText = (a: string, b: string) => (a === b ? prettyDate(a) : `${prettyDate(a)} – ${prettyDate(b)}`);

/* ---------- Sales lines (posted invoices less posted credit notes; excl. VAT, after discount) ---------- */

export type SalesLine = {
  doc: string; cn: boolean; date: string; hour: number | null; customerId: string; customer: string;
  group: string; location: string; rep: string; category: string; s: number; p: number; noCost: boolean;
};

export async function salesLines(orgId: string, from: string, to: string): Promise<SalesLine[]> {
  const rows = await db.execute<{
    doc: string; kind: string; date: string; time: string | null; customer_id: string | null; customer_name: string;
    category: string | null; county: string | null; sales_rep: string; src_rep: string | null; subgroup: string | null;
    net: string; cost: string; has_cost: boolean;
  }>(sql`
    select d.no as doc, d.kind, d.date::text as date, d.time, d.customer_id, coalesce(c.name, d.customer_name) as customer_name,
      c.category, c.county, d.sales_rep,
      (select sd.sales_rep from sales_doc_lines sl join sales_docs sd on sd.id = sl.doc_id where sl.id = l.source_line_id) as src_rep,
      i.subgroup,
      l.price * l.qty * (1 - l.disc_pct / 100) as net,
      coalesce(l.unit_cost, i.avg_cost, 0) * (l.qty + l.bonus) * (case when l.pw = 'P' then 1 else greatest(l.pack_size, 1) end) as cost,
      coalesce(l.unit_cost, i.avg_cost, 0) > 0 as has_cost
    from sales_doc_lines l
    join sales_docs d on d.id = l.doc_id
    left join customers c on c.id = d.customer_id
    left join items i on i.id = l.item_id
    where d.org_id = ${orgId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV','CREDIT_NOTE')
      and d.date between ${from} and ${to}`);
  return rows.map((r) => {
    const cn = r.kind === "CREDIT_NOTE";
    const net = Number(r.net), cost = Number(r.cost);
    const walkIn = !r.customer_id || r.category === null;
    return {
      doc: r.doc, cn, date: r.date, hour: r.time ? Number(r.time.slice(0, 2)) : null,
      customerId: r.customer_id ?? r.customer_name, customer: r.customer_name || "Unknown",
      group: walkIn ? "Walk-in / Unregistered" : r.category!, location: walkIn ? "Walk-in / Unregistered" : r.county || "Unassigned",
      rep: ((cn ? r.src_rep : r.sales_rep) || "").trim() || "Unassigned", category: r.subgroup ?? "Unlinked item",
      s: cn ? -net : net, p: cn ? -(net - cost) : net - cost, noCost: !cn && !r.has_cost,
    };
  });
}

export function agg(lines: SalesLine[]) {
  let s = 0, p = 0;
  const docs = new Set<string>();
  for (const l of lines) { s += l.s; p += l.p; if (!l.cn) docs.add(l.doc); }
  return { s: round2(s), p: round2(p), n: docs.size };
}

/* ---------- Purchases, payments, expenses ---------- */

export type MoneyRow = { date: string; party: string; partyId: string; amount: number; kind: string; method?: string; chequeDate?: string | null; status?: string; ref?: string };

export async function purchaseRows(orgId: string, to: string): Promise<MoneyRow[]> {
  const rows = await db.execute<{ date: string; party: string; party_id: string; amount: string; kind: string }>(sql`
    select date::text as date, supplier_name as party, coalesce(supplier_id::text, supplier_name) as party_id,
      case when kind = 'GOODS_RET' then -amount else amount end as amount, kind
    from purchase_docs where org_id = ${orgId} and status = 'POSTED' and date <= ${to}`);
  return rows.map((r) => ({ ...r, partyId: r.party_id, amount: Number(r.amount) }));
}

export async function paymentRows(orgId: string, to: string): Promise<MoneyRow[]> {
  const rows = await db.execute<{ date: string; party: string; party_id: string; amount: string; method: string; cheque_date: string | null; status: string; ref: string }>(sql`
    select date::text as date, name as party, coalesce(supplier_id::text, name) as party_id, amount, method,
      cheque_date::text as cheque_date, status, coalesce(nullif(reference,''), no) as ref
    from cash_transactions where org_id = ${orgId} and kind = 'PAYMENT' and (status = 'POSTED' or method = 'Cheque') and date <= ${to}`);
  return rows.map((r) => ({ ...r, partyId: r.party_id, kind: "PAYMENT", amount: Number(r.amount), chequeDate: r.cheque_date }));
}

/** Post-dated supplier cheques, posted or not, clearing after today. */
export async function postDatedCheques(orgId: string) {
  const rows = await db.execute<{ clears: string; party: string; amount: string; ref: string; status: string }>(sql`
    select coalesce(cheque_date, date)::text as clears, name as party, amount, coalesce(nullif(reference,''), no) as ref, status
    from cash_transactions where org_id = ${orgId} and kind = 'PAYMENT' and method = 'Cheque' and coalesce(cheque_date, date) > ${today()}
    order by clears`);
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

export async function expenseRows(orgId: string, from: string, to: string) {
  const rows = await db.execute<{ date: string; account: string; amount: string }>(sql`
    select e.date::text as date, coalesce(a.name, 'Unnamed account') as account, e.amount
    from expenses e left join expense_accounts a on a.id = e.account_id
    where e.org_id = ${orgId} and e.status = 'POSTED' and e.date between ${from} and ${to}`);
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}
