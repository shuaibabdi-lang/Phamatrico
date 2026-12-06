import "server-only";
import { and, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { schema, type Executor } from "@/db";
import { AppError } from "./errors";
import { addDays, cents, ksh, round2, termDays, today } from "./format";

/* ---------- Ledger rows (posted only). dr increases what the party owes us (customers) / we owe (suppliers: cr). ---------- */

export type LedgerRow = {
  party_id: string; date: string; type: string; kind: number; ref: string; descr: string;
  dr: number; cr: number; doc_id: string; seq: string;
};

function customerRowsSql(orgId: string, customerId?: string) {
  const c = customerId ? sql`and customer_id = ${customerId}` : sql``;
  return sql`
    select customer_id as party_id, date::text as date, 'INV' as type, 0 as kind, reference as ref, no as descr,
           amount as dr, 0 as cr, id as doc_id, created_at::text as seq
      from sales_docs where org_id = ${orgId} and status = 'POSTED' and kind in ('CASH_INV','SALES_INV') and customer_id is not null ${c}
    union all
    select customer_id, date::text, 'CSH', 2, no, 'Cash tendered', 0, least(tendered, amount), id, created_at::text
      from sales_docs where org_id = ${orgId} and status = 'POSTED' and kind = 'CASH_INV' and tendered > 0 and customer_id is not null ${c}
    union all
    select customer_id, date::text, 'RCP', 1, coalesce(nullif(reference,''), no), coalesce(nullif(note,''), nullif(reference,''), no), 0, amount, id, created_at::text
      from cash_transactions where org_id = ${orgId} and status = 'POSTED' and kind = 'RECEIPT' and customer_id is not null ${c}
    union all
    select customer_id, date::text, 'CRN', 1, no, 'Credit note', 0, amount, id, created_at::text
      from sales_docs where org_id = ${orgId} and status = 'POSTED' and kind = 'CREDIT_NOTE' and customer_id is not null ${c}
    union all
    select customer_id, date::text, case when type = 'DEBIT' then 'DJN' else 'CJN' end, 1, coalesce(nullif(reference,''), no), reason,
           case when type = 'DEBIT' then amount else 0 end, case when type = 'CREDIT' then amount else 0 end, id, created_at::text
      from party_journals where org_id = ${orgId} and status = 'POSTED' and kind = 'CUSTOMER' and customer_id is not null ${c}`;
}

function supplierRowsSql(orgId: string, supplierId?: string) {
  const c = supplierId ? sql`and supplier_id = ${supplierId}` : sql``;
  return sql`
    select supplier_id as party_id, date::text as date, 'INV' as type, 0 as kind, reference as ref, no as descr,
           0 as dr, amount as cr, id as doc_id, created_at::text as seq
      from purchase_docs where org_id = ${orgId} and status = 'POSTED' and kind = 'SUP_INV' and supplier_id is not null ${c}
    union all
    select supplier_id, date::text, 'PAY', 1, coalesce(nullif(reference,''), no), coalesce(nullif(note,''), nullif(reference,''), no), amount, 0, id, created_at::text
      from cash_transactions where org_id = ${orgId} and status = 'POSTED' and kind = 'PAYMENT' and supplier_id is not null ${c}
    union all
    select supplier_id, date::text, 'GRT', 1, no, 'Goods returned', amount, 0, id, created_at::text
      from purchase_docs where org_id = ${orgId} and status = 'POSTED' and kind = 'GOODS_RET' and supplier_id is not null ${c}
    union all
    select supplier_id, date::text, case when type = 'DEBIT' then 'DJN' else 'CJN' end, 1, coalesce(nullif(reference,''), no), reason,
           case when type = 'DEBIT' then amount else 0 end, case when type = 'CREDIT' then amount else 0 end, id, created_at::text
      from party_journals where org_id = ${orgId} and status = 'POSTED' and kind = 'SUPPLIER' and supplier_id is not null ${c}`;
}

export type PartyKind = "customer" | "supplier";
const rowsSql = (kind: PartyKind, orgId: string, id?: string) =>
  kind === "customer" ? customerRowsSql(orgId, id) : supplierRowsSql(orgId, id);
/** Sign: customers owe dr - cr; we owe suppliers cr - dr. */
const delta = (kind: PartyKind, r: { dr: number; cr: number }) => (kind === "customer" ? r.dr - r.cr : r.cr - r.dr);

export async function ledgerRows(ex: Executor, kind: PartyKind, orgId: string, partyId: string): Promise<LedgerRow[]> {
  const rows = await ex.execute<LedgerRow>(sql`select * from (${rowsSql(kind, orgId, partyId)}) x order by date, kind, seq`);
  return rows.map((r) => ({ ...r, dr: Number(r.dr), cr: Number(r.cr), kind: Number(r.kind) }));
}

/** Actual balance per party (opening + posted movements up to asOf). */
export async function balances(ex: Executor, kind: PartyKind, orgId: string, asOf?: string): Promise<Map<string, number>> {
  const table = kind === "customer" ? sql`customers` : sql`suppliers`;
  const d = asOf ? sql`and x.date <= ${asOf}` : sql``;
  const sign = kind === "customer" ? sql`x.dr - x.cr` : sql`x.cr - x.dr`;
  const rows = await ex.execute<{ id: string; bal: string }>(sql`
    select p.id, p.opening_balance + coalesce(sum(${sign}) filter (where x.party_id is not null ${d}), 0) as bal
    from ${table} p left join (${rowsSql(kind, orgId)}) x on x.party_id = p.id
    where p.org_id = ${orgId} group by p.id, p.opening_balance`);
  return new Map(rows.map((r) => [r.id, round2(Number(r.bal))]));
}

export async function balanceOf(ex: Executor, kind: PartyKind, orgId: string, partyId: string, asOf?: string) {
  return (await balances(ex, kind, orgId, asOf)).get(partyId) ?? 0;
}

/* ---------- Open invoices (for allocation and credit control) ---------- */

export type OpenInvoice = { id: string; no: string; date: string; amount: number; open: number; payTerm?: string; payDue?: string | null; reference: string };

/** Customer invoices: unpaid = amount - paid at sale - allocated by posted receipts. */
export async function openCustomerInvoices(ex: Executor, orgId: string, customerId: string): Promise<OpenInvoice[]> {
  const rows = await ex.execute<{ id: string; no: string; date: string; amount: string; tendered: string | null; pay_term: string; reference: string; allocated: string }>(sql`
    select d.id, d.no, d.date::text as date, d.amount, d.tendered, d.pay_term, d.reference,
      coalesce((select sum(a.amount) from allocations a join cash_transactions t on t.id = a.cash_tx_id
                where a.sales_doc_id = d.id and t.status = 'POSTED'), 0) as allocated
    from sales_docs d
    where d.org_id = ${orgId} and d.customer_id = ${customerId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV')
    order by d.date, d.no`);
  return rows
    .map((r) => {
      const amount = Number(r.amount);
      const paid = r.tendered == null ? (termDays(r.pay_term) > 0 ? 0 : amount) : Math.min(Number(r.tendered), amount);
      return { id: r.id, no: r.no, date: r.date, amount, open: round2(Math.max(0, amount - paid - Number(r.allocated))), payTerm: r.pay_term, reference: r.reference };
    })
    .filter((r) => r.open > 0.004);
}

/** Supplier invoices: open = amount - allocated by posted payments - posted goods returned against it. */
export async function openSupplierInvoices(ex: Executor, orgId: string, supplierId: string): Promise<OpenInvoice[]> {
  const rows = await ex.execute<{ id: string; no: string; date: string; amount: string; pay_due: string | null; reference: string; allocated: string; returned: string }>(sql`
    select d.id, d.no, d.date::text as date, d.amount, d.pay_due::text as pay_due, d.reference,
      coalesce((select sum(a.amount) from allocations a join cash_transactions t on t.id = a.cash_tx_id
                where a.purchase_doc_id = d.id and t.status = 'POSTED'), 0) as allocated,
      coalesce((select sum(round(rl.price * rl.qty * (1 - rl.disc_pct/100) * (1 + rl.vat_pct/100), 2))
                from purchase_doc_lines rl join purchase_docs r on r.id = rl.doc_id
                join purchase_doc_lines sl on sl.id = rl.source_line_id
                where sl.doc_id = d.id and r.status = 'POSTED'), 0) as returned
    from purchase_docs d
    where d.org_id = ${orgId} and d.supplier_id = ${supplierId} and d.status = 'POSTED' and d.kind = 'SUP_INV'
    order by d.date, d.no`);
  return rows
    .map((r) => ({
      id: r.id, no: r.no, date: r.date, amount: Number(r.amount), payDue: r.pay_due, reference: r.reference,
      open: round2(Math.max(0, Number(r.amount) - Number(r.allocated) - Number(r.returned))),
    }))
    .filter((r) => r.open > 0.004);
}

/* ---------- Credit control ---------- */

export async function customerCreditCheck(ex: Executor, orgId: string, customerId: string, amount: number, onCredit: boolean) {
  const [c] = await ex.select().from(schema.customers).where(and(eq(schema.customers.orgId, orgId), eq(schema.customers.id, customerId)));
  if (!c) return;
  const total = await balanceOf(ex, "customer", orgId, customerId);
  const t = today();
  const notDue = (await openCustomerInvoices(ex, orgId, customerId))
    .filter((x) => termDays(x.payTerm!) > 0 && addDays(x.date, termDays(x.payTerm!)) >= t)
    .reduce((s, x) => s + x.open, 0);
  const overdue = Math.max(0, total - Number(c.openingBalance) - notDue);
  if (cents(overdue) > 0) {
    throw new AppError(`Payment terms exceeded: ${c.name} has ${ksh(overdue)} past its payment terms. Clear the overdue balance before posting.`);
  }
  const add = onCredit ? amount : 0;
  const limit = Number(c.creditLimit);
  if (add > 0 && limit <= 0) {
    throw new AppError(`No credit limit for ${c.name}, so credit invoices are blocked. Set a credit limit in Customer Setup.`);
  }
  if (limit > 0 && cents(total + add) > cents(limit)) {
    throw new AppError(`Credit limit exceeded for ${c.name}: the balance would be ${ksh(total + add)} against a limit of ${ksh(limit)}.`);
  }
}

export async function supplierCreditCheck(ex: Executor, orgId: string, supplierId: string, amount: number) {
  const [s] = await ex.select().from(schema.suppliers).where(and(eq(schema.suppliers.orgId, orgId), eq(schema.suppliers.id, supplierId)));
  if (!s) return;
  const total = await balanceOf(ex, "supplier", orgId, supplierId);
  const t = today();
  const notDue = (await openSupplierInvoices(ex, orgId, supplierId))
    .filter((x) => !x.payDue || x.payDue >= t)
    .reduce((sum, x) => sum + x.open, 0);
  const overdue = Math.max(0, total - Number(s.openingBalance) - notDue);
  if (cents(overdue) > 0) {
    throw new AppError(`Payment terms exceeded: invoices from ${s.name} have ${ksh(overdue)} past their pay due date. Settle them before posting.`);
  }
  const limit = Number(s.creditLimit);
  if (amount > 0 && limit <= 0) {
    throw new AppError(`No credit limit for ${s.name}, so supplier invoices are blocked. Set a credit limit in Supplier Setup.`);
  }
  if (limit > 0 && cents(total + amount) > cents(limit)) {
    throw new AppError(`Credit limit exceeded for ${s.name}: the balance would be ${ksh(total + amount)} against a limit of ${ksh(limit)}.`);
  }
}

/* ---------- Statements and ageing ---------- */

export type StatementLine = LedgerRow & { balance: number };
export type Statement = { bf: number; lines: StatementLine[]; total: number; ageing: [number, number, number, number] };

const monthNo = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

/**
 * Brought-forward, running balance and total due. Ageing boxes (current, 1, 2, 3+ months) treat
 * payments as settling the oldest debt first, so the remaining balance sits on the newest invoices.
 */
export function buildStatement(kind: PartyKind, opening: number, rows: LedgerRow[], start: string, end: string): Statement {
  let bf = cents(opening), total = cents(opening);
  const gross = [0, 0, 0];
  const lines: StatementLine[] = [];
  for (const r of rows) {
    const d = cents(delta(kind, r));
    if (r.date < start) bf += d;
    if (r.date <= end) {
      total += d;
      const isDebt = kind === "customer" ? r.type === "INV" || r.type === "DJN" : r.type === "INV" || r.type === "CJN";
      const off = monthNo(end) - monthNo(r.date);
      if (isDebt && off >= 0 && off <= 2) gross[off] += cents(kind === "customer" ? r.dr : r.cr);
    }
  }
  let bal = bf;
  for (const r of rows) {
    if (r.date < start || r.date > end) continue;
    bal += cents(delta(kind, r));
    lines.push({ ...r, balance: bal / 100 });
  }
  let cap = total;
  const box = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    box[i] = Math.max(0, Math.min(gross[i], cap));
    cap -= box[i];
  }
  return { bf: bf / 100, lines, total: total / 100, ageing: [box[0] / 100, box[1] / 100, box[2] / 100, (total - box[0] - box[1] - box[2]) / 100] };
}

export async function statementFor(ex: Executor, kind: PartyKind, orgId: string, partyId: string, start: string, end: string) {
  const table = kind === "customer" ? schema.customers : schema.suppliers;
  const [p] = await ex.select().from(table).where(and(eq(table.orgId, orgId), eq(table.id, partyId)));
  if (!p) throw new AppError(kind === "customer" ? "Customer not found." : "Supplier not found.");
  const rows = await ledgerRows(ex, kind, orgId, partyId);
  return { party: p, ...buildStatement(kind, Number(p.openingBalance), rows, start, end) };
}

/** Ageing for every party as at a date, plus balances. */
export async function ageingAll(ex: Executor, kind: PartyKind, orgId: string, asOf: string) {
  const table = kind === "customer" ? schema.customers : schema.suppliers;
  const parties = await ex.select().from(table).where(eq(table.orgId, orgId));
  const all = await ex.execute<LedgerRow>(sql`select * from (${rowsSql(kind, orgId)}) x where x.date <= ${asOf} order by date, kind, seq`);
  const byParty = new Map<string, LedgerRow[]>();
  for (const r of all) {
    const row = { ...r, dr: Number(r.dr), cr: Number(r.cr), kind: Number(r.kind) };
    (byParty.get(r.party_id) ?? byParty.set(r.party_id, []).get(r.party_id)!).push(row);
  }
  return parties.map((p) => {
    const s = buildStatement(kind, Number(p.openingBalance), byParty.get(p.id) ?? [], asOf, asOf);
    return { party: p, balance: s.total, ageing: s.ageing, transactions: (byParty.get(p.id) ?? []).length };
  });
}
