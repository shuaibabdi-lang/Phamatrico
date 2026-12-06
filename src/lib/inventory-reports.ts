import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { addDays, daysBetween, expiryLastDay, round2, round4, today } from "@/lib/format";

export type PriceRow = { id: string; code: string; name: string; pack: number; wsale: number; min: number; tax: string };

/** Items for the price list, filtered by status (active / blocked / all) and search text. */
export async function priceListRows(orgId: string, status: string, q: string): Promise<PriceRow[]> {
  const st = status === "blocked" ? sql`and blocked` : status === "all" ? sql`` : sql`and not blocked`;
  const like = q ? sql`and (code ilike ${`%${q}%`} or description ilike ${`%${q}%`})` : sql``;
  const rows = await db.execute<{ id: string; code: string; description: string; pack_size: string; wholesale_price: string; min_price: string; tax_code: string }>(sql`
    select id, code, description, pack_size, wholesale_price, min_price, tax_code from items
    where org_id = ${orgId} ${st} ${like} order by description, code`);
  return rows.map((r) => ({
    id: r.id, code: r.code, name: r.description, pack: Number(r.pack_size) || 1,
    wsale: Number(r.wholesale_price), min: Number(r.min_price), tax: r.tax_code,
  }));
}

export type ExpiryRow = { key: string; code: string; name: string; pack: number; batch: string; expiry: string; days: number; qty: number; value: number };

/** Posted batches with stock and an expiry inside the window (months ahead; -1 = expired only; null = all). */
export async function expiryRows(orgId: string, months: number | null): Promise<ExpiryRow[]> {
  const rows = await db.execute<{ item_id: string; code: string; description: string; pack_size: string; avg_cost: string; last_cost: string; batch: string; expiry: string; qty: string }>(sql`
    select m.item_id, i.code, i.description, i.pack_size, i.avg_cost, i.last_cost, m.batch, m.expiry,
      sum(case when m.io = 'IN' then m.qty else -m.qty end) as qty
    from stock_movements m join items i on i.id = m.item_id
    where m.org_id = ${orgId} and m.posted and m.expiry <> ''
    group by m.item_id, i.code, i.description, i.pack_size, i.avg_cost, i.last_cost, m.batch, m.expiry
    having sum(case when m.io = 'IN' then m.qty else -m.qty end) > 0`);
  const now = today();
  const limit = months === null ? null : months <= 0 ? now : addMonths(now, months);
  return rows
    .map((r) => {
      const last = expiryLastDay(r.expiry.slice(0, 7));
      const qty = round4(Number(r.qty)), cost = Number(r.avg_cost) || Number(r.last_cost) || 0;
      return {
        key: `${r.item_id}|${r.batch}|${r.expiry}`, code: r.code, name: r.description, pack: Number(r.pack_size) || 1,
        batch: r.batch, expiry: r.expiry.slice(0, 7), days: daysBetween(now, last), qty, value: round2(qty * cost),
      };
    })
    .filter((r) => (months === -1 ? r.days < 0 : limit === null ? true : expiryLastDay(r.expiry) <= limit))
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name));
}

function addMonths(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

export type DeadRow = { id: string; code: string; name: string; pack: number; qty: number; value: number; lastSale: string | null; lastMove: string | null };

/** Items with stock on hand and no posted sale (cash or sales invoice) in the last `days` days. */
export async function deadStockRows(orgId: string, days: number): Promise<DeadRow[]> {
  const since = addDays(today(), -days);
  const rows = await db.execute<{ id: string; code: string; description: string; pack_size: string; avg_cost: string; last_cost: string; qty: string; last_sale: string | null; last_move: string | null }>(sql`
    select i.id, i.code, i.description, i.pack_size, i.avg_cost, i.last_cost,
      sum(case when m.io = 'IN' then m.qty else -m.qty end) as qty,
      max(case when m.io = 'OUT' and m.doc_type in ('CASH_INV','SALES_INV') then m.date end)::text as last_sale,
      max(m.date)::text as last_move
    from items i join stock_movements m on m.item_id = i.id and m.posted
    where i.org_id = ${orgId} and not i.blocked
    group by i.id
    having sum(case when m.io = 'IN' then m.qty else -m.qty end) > 0
      and coalesce(max(case when m.io = 'OUT' and m.doc_type in ('CASH_INV','SALES_INV') then m.date end), '1900-01-01') < ${since}`);
  return rows
    .map((r) => {
      const qty = round4(Number(r.qty));
      return {
        id: r.id, code: r.code, name: r.description, pack: Number(r.pack_size) || 1, qty,
        value: round2(qty * (Number(r.avg_cost) || Number(r.last_cost) || 0)), lastSale: r.last_sale, lastMove: r.last_move,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export type OnHandRow = { id: string; code: string; name: string; pack: number; qty: number; avgPack: number; value: number };

/** Stock on hand valuation at average cost (posted movements, non-zero balances). */
export async function onHandRows(orgId: string, q: string): Promise<OnHandRow[]> {
  const like = q ? sql`and (i.code ilike ${`%${q}%`} or i.description ilike ${`%${q}%`})` : sql``;
  const rows = await db.execute<{ id: string; code: string; description: string; pack_size: string; avg_cost: string; last_cost: string; qty: string }>(sql`
    select i.id, i.code, i.description, i.pack_size, i.avg_cost, i.last_cost,
      sum(case when m.io = 'IN' then m.qty else -m.qty end) as qty
    from items i join stock_movements m on m.item_id = i.id and m.posted
    where i.org_id = ${orgId} ${like}
    group by i.id
    having sum(case when m.io = 'IN' then m.qty else -m.qty end) <> 0
    order by i.description`);
  return rows.map((r) => {
    const pack = Number(r.pack_size) || 1, qty = round4(Number(r.qty)), unit = Number(r.avg_cost) || Number(r.last_cost) || 0;
    return { id: r.id, code: r.code, name: r.description, pack, qty, avgPack: round2(unit * pack), value: round2(qty * unit) };
  });
}
