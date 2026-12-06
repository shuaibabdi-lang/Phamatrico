import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { schema, type Executor } from "@/db";
import type { PriceFormula } from "@/db/schema";
import { AppError } from "./errors";
import { expiryText, isUsable, num, pcsPer, round2, round4, today, wp } from "./format";
import { nextNumber } from "./numbering";

export type Item = typeof schema.items.$inferSelect;
export type Batch = { batch: string; expiry: string; qty: number; firstIn: string | null };

/** Lock item rows so concurrent posts on the same items run one after the other. */
export async function lockItems(tx: Executor, orgId: string, itemIds: string[]): Promise<Map<string, Item>> {
  const ids = [...new Set(itemIds)];
  if (!ids.length) return new Map();
  const rows = await tx
    .select().from(schema.items)
    .where(and(eq(schema.items.orgId, orgId), inArray(schema.items.id, ids)))
    .orderBy(schema.items.id)
    .for("update");
  return new Map(rows.map((r) => [r.id, r]));
}

/** Posted batch balances of one item, oldest first receipt first. Expired batches are included. */
export async function batchBalances(ex: Executor, orgId: string, itemId: string): Promise<Batch[]> {
  const rows = await ex.execute<{ batch: string; expiry: string; qty: string; first_in: string | null }>(sql`
    select batch, expiry,
      sum(case when io = 'IN' then qty else -qty end) as qty,
      min(case when io = 'IN' then date::text || ' ' || created_at::text end) as first_in
    from stock_movements
    where org_id = ${orgId} and item_id = ${itemId} and posted
    group by batch, expiry
    order by first_in nulls first, batch`);
  return rows.map((r) => ({ batch: r.batch, expiry: r.expiry, qty: round4(Number(r.qty)), firstIn: r.first_in }));
}

/** Stock on hand in pieces (all posted movements, expired included). */
export async function onHandMap(ex: Executor, orgId: string, itemIds?: string[]): Promise<Map<string, number>> {
  const filter = itemIds?.length ? sql`and item_id in ${itemIds}` : sql``;
  const rows = await ex.execute<{ item_id: string; qty: string }>(sql`
    select item_id, sum(case when io = 'IN' then qty else -qty end) as qty
    from stock_movements where org_id = ${orgId} and posted ${filter}
    group by item_id`);
  return new Map(rows.map((r) => [r.item_id, round4(Number(r.qty))]));
}

export const unitCostOf = (it: Pick<Item, "avgCost" | "lastCost">) => Number(it.avgCost) || Number(it.lastCost) || 0;

/** Prices from the price formula, per pack. Returns null when the item has no cost. */
export function formulaPrices(it: Pick<Item, "avgCost" | "lastCost" | "packSize">, f: PriceFormula) {
  const perPiece = f.basis === "last" ? Number(it.lastCost) : Number(it.avgCost) || Number(it.lastCost);
  const base = perPiece * (Number(it.packSize) > 0 ? Number(it.packSize) : 1);
  if (!(base > 0)) return null;
  return { minPrice: round2(base * f.minX), wholesalePrice: round2(base * f.wsX), maxPrice: round2(base * f.maxX) };
}

/**
 * A stock receipt (supplier invoice or excess journal) updates the weighted average and the last cost,
 * then re-prices the item from the formula. Call before inserting the receipt's movements.
 * `state` carries running on-hand and average across several lines of the same item in one document.
 */
export async function applyReceiptCost(
  tx: Executor, item: Item, receivedPieces: number, unitCost: number, formula: PriceFormula,
  state: Map<string, { q: number; avg: number }>,
) {
  let s = state.get(item.id);
  if (!s) {
    const oh = (await onHandMap(tx, item.orgId, [item.id])).get(item.id) ?? 0;
    s = { q: Math.max(0, oh), avg: unitCostOf(item) };
    state.set(item.id, s);
  }
  s.avg = s.q > 0 && s.avg > 0 ? (s.q * s.avg + receivedPieces * unitCost) / (s.q + receivedPieces) : unitCost;
  s.q += receivedPieces;
  const next = { ...item, avgCost: round4(s.avg), lastCost: round4(unitCost) };
  const prices = formulaPrices(next, formula);
  await tx.update(schema.items)
    .set({ avgCost: next.avgCost, lastCost: next.lastCost, ...(prices ?? {}) })
    .where(eq(schema.items.id, item.id));
  Object.assign(item, next, prices ?? {});
}

export type Part = { batch: string; expiry: string; qty: number };

/**
 * Take `need` pieces from the usable batches, oldest first. Expired batches are never issued.
 * `used` tracks pieces already taken by earlier lines of the same document.
 */
export function allocateFifo(batches: Batch[], need: number, used: Map<string, number>, on = today()) {
  const parts: Part[] = [];
  let left = round4(need);
  for (const b of batches) {
    if (left <= 0) break;
    if (!isUsable(b.expiry, on)) continue;
    const key = b.batch + "|" + b.expiry;
    const avail = round4(b.qty - (used.get(key) ?? 0));
    if (avail <= 0) continue;
    const take = Math.min(avail, left);
    parts.push({ batch: b.batch, expiry: b.expiry, qty: round4(take) });
    used.set(key, round4((used.get(key) ?? 0) + take));
    left = round4(left - take);
  }
  return { parts, short: left };
}

export const shortageMessage = (name: string, need: number, short: number, pw: string, pack: number) =>
  `Not enough stock: ${name} needs ${num(need / pcsPer(pw, pack))} ${pw}, short by ${num(short / pcsPer(pw, pack))} ${pw}.`;

export type MovementInput = Omit<typeof schema.stockMovements.$inferInsert, "id" | "no" | "orgId" | "createdAt">;

/** Insert movements, each with the next journal number. */
export async function insertMovements(tx: Executor, orgId: string, rows: MovementInput[]) {
  for (const r of rows) {
    const no = await nextNumber(tx, orgId, "journal");
    await tx.insert(schema.stockMovements).values({ ...r, orgId, no });
  }
}

export function batchLabel(b: { batch: string; expiry: string; qty: number }, pack: number) {
  const exp = b.expiry ? expiryText(b.expiry) : "none";
  return `${b.batch || "(no batch)"} · exp ${exp} · ${wp(b.qty, pack)} left${b.expiry && !isUsable(b.expiry) ? " · EXPIRED" : ""}`;
}

export function assertPositive(n: number, msg: string) {
  if (!(n > 0)) throw new AppError(msg);
}
