import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { schema, type Executor } from "@/db";
import type { PriceFormula } from "@/db/schema";
import { AppError } from "./errors";
import { assertPeriodOpen } from "./company";
import { nextNo, nextNumber } from "./numbering";
import {
  applyReceiptCost, batchBalances, formulaPrices, insertMovements, lockItems, unitCostOf, type Item,
} from "./stock";
import { parseExpiry, pcsPer, round2, round4, wp } from "./format";

/* ---------- Items ---------- */

/** First letter of the name + (highest numeric suffix among codes with that letter, floor 10000) + 1. */
export async function generateItemCode(ex: Executor, orgId: string, name: string) {
  const m = name.toUpperCase().match(/[A-Z]/);
  if (!m) return "";
  const L = m[0];
  const rows = await ex.execute<{ mx: string | null }>(sql`
    select max(substring(code from 2)::bigint) as mx from items
    where org_id = ${orgId} and left(code, 1) = ${L} and substring(code from 2) ~ '^[0-9]+$'`);
  const mx = Math.max(10000, Number(rows[0]?.mx ?? 0));
  return L + (mx + 1);
}

export type ItemInput = {
  name: string; packSize: number; subgroup: string; taxCode: string;
  retailPrice: number; tradePrice: number; wholesalePrice: number; minPrice: number; maxPrice: number;
  lastCostPerPack: number; avgCostPerPack: number; avgChanged: boolean;
  inclusive: boolean; physical: boolean; controlled: boolean;
};

export async function saveItem(ex: Executor, orgId: string, input: ItemInput, id?: string, lock = false) {
  const name = input.name.trim();
  const existing = id
    ? (await ex.select().from(schema.items).where(and(eq(schema.items.orgId, orgId), eq(schema.items.id, id))))[0]
    : undefined;
  if (id && !existing) throw new AppError("This item no longer exists.");
  if (!lock) {
    if (!name) throw new AppError("Enter a name.");
    if (!existing && !/[A-Za-z]/.test(name)) throw new AppError("The name needs at least one letter so a code can be generated.");
    if (!(input.packSize > 0)) throw new AppError("Unit must be a number greater than 0.");
  }
  const pack = lock ? Number(existing!.packSize) || 1 : input.packSize;
  for (const [k, v] of Object.entries({
    "Last cost": input.lastCostPerPack, "Average cost": input.avgCostPerPack, "Wholesale price": input.wholesalePrice,
    "Minimum price": input.minPrice, "Maximum price": input.maxPrice, "Selling price": input.retailPrice, "Trade price": input.tradePrice,
  })) if (!(v >= 0)) throw new AppError(`${k} cannot be negative.`);

  const costs = {
    lastCost: round4(input.lastCostPerPack / pack),
    avgCost: existing && !input.avgChanged ? existing.avgCost : round4(input.avgCostPerPack / pack),
  };
  const common = {
    ...costs, taxCode: input.taxCode, wholesalePrice: round2(input.wholesalePrice), minPrice: round2(input.minPrice),
    maxPrice: round2(input.maxPrice), inclusive: input.inclusive,
  };
  if (existing) {
    await ex.update(schema.items).set(lock ? common : {
      ...common, description: name, packSize: pack, subgroup: input.subgroup, retailPrice: round2(input.retailPrice),
      tradePrice: round2(input.tradePrice), physical: input.physical, controlled: input.controlled,
    }).where(eq(schema.items.id, existing.id));
    return { code: existing.code, created: false };
  }
  const code = await generateItemCode(ex, orgId, name);
  const [dup] = await ex.select({ id: schema.items.id }).from(schema.items)
    .where(and(eq(schema.items.orgId, orgId), sql`lower(${schema.items.code}) = lower(${code})`));
  if (dup) throw new AppError("That code already exists.");
  await ex.insert(schema.items).values({
    orgId, code, description: name, packSize: pack, subgroup: input.subgroup, retailPrice: round2(input.retailPrice),
    tradePrice: round2(input.tradePrice), physical: input.physical, controlled: input.controlled, ...common,
  });
  return { code, created: true };
}

/** Item ids that appear in any stock movement or document line. */
export async function itemsWithHistory(ex: Executor, orgId: string, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await ex.execute<{ item_id: string }>(sql`
    select item_id from stock_movements where org_id = ${orgId} and item_id in ${ids}
    union select item_id from sales_doc_lines where org_id = ${orgId} and item_id in ${ids}
    union select item_id from purchase_doc_lines where org_id = ${orgId} and item_id in ${ids}
    union select item_id from stock_take_lines where org_id = ${orgId} and item_id in ${ids}`);
  return new Set(rows.map((r) => r.item_id));
}

/* ---------- Price formula ---------- */

export async function applyFormulaToAll(ex: Executor, orgId: string, f: PriceFormula) {
  const all = await ex.select().from(schema.items).where(eq(schema.items.orgId, orgId));
  let n = 0;
  for (const it of all) {
    const p = formulaPrices(it, f);
    if (!p) continue;
    n++;
    if (p.minPrice !== it.minPrice || p.wholesalePrice !== it.wholesalePrice || p.maxPrice !== it.maxPrice) {
      await ex.update(schema.items).set(p).where(eq(schema.items.id, it.id));
    }
  }
  return n;
}

/* ---------- Inventory journals (manual EXPIRED / EXCESS adjustments) ---------- */

export type JournalInput = {
  date: string; reference: string; adj: "EXPIRED" | "EXCESS"; itemId: string;
  batchKey?: string; // OUT: "batch|expiry" of the chosen batch
  batch?: string; expiry?: string; // IN
  qty: number; pw: "W" | "P"; unitCost?: number; note: string;
};

export const journalDescription = (docType: string, note: string) =>
  (docType === "EXPIRED" ? "EXPIRED REMOVAL" : docType === "EXCESS" ? "EXCESS RECEIPT" : docType) + (note ? " - " + note : "");

export async function saveJournal(ex: Executor, orgId: string, userName: string, input: JournalInput, id?: string) {
  if (!input.date) throw new AppError("Choose a journal date.");
  if (!input.itemId) throw new AppError("Choose an item.");
  if (!(input.qty > 0)) throw new AppError("Quantity must be more than zero.");
  await assertPeriodOpen(ex, orgId, input.date);
  const [item] = await ex.select().from(schema.items).where(and(eq(schema.items.orgId, orgId), eq(schema.items.id, input.itemId)));
  if (!item) throw new AppError("Choose an item.");
  const pack = Number(item.packSize) || 1;
  const pieces = round4(input.qty * pcsPer(input.pw, pack));
  let batch = "", expiry = "", unitCost: number;

  if (input.adj === "EXPIRED") {
    if (input.batchKey == null || input.batchKey === "") throw new AppError("Choose the batch to remove. Expired batches are listed too.");
    [batch, expiry] = input.batchKey.split("|");
    expiry = expiry ?? "";
    const b = (await batchBalances(ex, orgId, item.id)).find((x) => x.batch === batch && x.expiry === expiry);
    if (!b || pieces > b.qty + 1e-9) throw new AppError(`Only ${wp(b?.qty ?? 0, pack)} left in batch ${batch || "(no batch)"}.`);
    unitCost = unitCostOf(item);
  } else {
    batch = String(input.batch ?? "").trim().toUpperCase();
    if (!batch) throw new AppError("Enter the batch number of the excess stock.");
    const exp = parseExpiry(String(input.expiry ?? ""));
    if (exp === null) throw new AppError("Expiry must be a month, for example 01/2028.");
    expiry = exp;
    if (!(Number(input.unitCost) >= 0)) throw new AppError("Enter a valid unit cost.");
    unitCost = round4(Number(input.unitCost));
  }

  const values = {
    date: input.date, itemId: item.id, io: (input.adj === "EXPIRED" ? "OUT" : "IN") as "IN" | "OUT", qty: pieces,
    enteredQty: input.qty, pw: input.pw, unitCost, total: round2(pieces * unitCost), batch, expiry,
    docType: input.adj, reference: input.reference.trim().slice(0, 60), note: input.note.trim().slice(0, 120),
  };
  if (id) {
    const [row] = await ex.select().from(schema.stockMovements)
      .where(and(eq(schema.stockMovements.orgId, orgId), eq(schema.stockMovements.id, id)));
    if (!row || !["EXPIRED", "EXCESS"].includes(row.docType)) throw new AppError("This journal no longer exists.");
    if (row.posted) throw new AppError("Posted journals are locked.");
    await ex.update(schema.stockMovements).set(values).where(eq(schema.stockMovements.id, id));
    return row.no;
  }
  const no = await nextNumber(ex, orgId, "journal");
  await ex.insert(schema.stockMovements).values({ ...values, orgId, no, userName, posted: false });
  return no;
}

/** Post manual journals all-or-nothing, in date then number order. */
export async function postJournals(tx: Executor, orgId: string, ids: string[], postedByName: string, formula: PriceFormula) {
  const rows = (await tx.select().from(schema.stockMovements).where(and(
    eq(schema.stockMovements.orgId, orgId), inArray(schema.stockMovements.id, ids),
    eq(schema.stockMovements.posted, false), inArray(schema.stockMovements.docType, ["EXPIRED", "EXCESS"]),
  ))).sort((a, b) => (a.date === b.date ? a.no - b.no : a.date < b.date ? -1 : 1));
  if (!rows.length) throw new AppError("Select an unposted journal to post.");
  for (const r of rows) await assertPeriodOpen(tx, orgId, r.date);

  const items = await lockItems(tx, orgId, rows.map((r) => r.itemId));
  // Simulate per item and batch from current posted balances.
  const bal = new Map<string, number>();
  for (const itemId of items.keys()) {
    for (const b of await batchBalances(tx, orgId, itemId)) bal.set(`${itemId}|${b.batch}|${b.expiry}`, b.qty);
  }
  for (const r of rows) {
    const k = `${r.itemId}|${r.batch}|${r.expiry}`;
    const have = bal.get(k) ?? 0;
    const pack = Number(items.get(r.itemId)!.packSize) || 1;
    if (r.io === "OUT") {
      if (r.qty > have + 1e-9) {
        throw new AppError(`Journal ${r.no} needs ${wp(r.qty, pack)} from batch ${r.batch || "(no batch)"}, but only ${wp(have, pack)} is left. Nothing was posted.`);
      }
      bal.set(k, round4(have - r.qty));
    } else bal.set(k, round4(have + r.qty));
  }

  const state = new Map<string, { q: number; avg: number }>();
  const now = new Date();
  for (const r of rows) {
    const item = items.get(r.itemId)! as Item;
    let unitCost = r.unitCost;
    if (r.io === "IN") {
      await applyReceiptCost(tx, item, r.qty, r.unitCost, formula, state);
    } else {
      unitCost = unitCostOf(item);
      const s = state.get(item.id);
      if (s) s.q = Math.max(0, s.q - r.qty);
    }
    await tx.update(schema.stockMovements)
      .set({ posted: true, postedByName, postedAt: now, unitCost, total: round2(r.qty * unitCost) })
      .where(eq(schema.stockMovements.id, r.id));
  }
  return rows.length;
}

/* ---------- Stock take ---------- */

export async function createStockTake(tx: Executor, orgId: string, userName: string, input: { date: string; description: string; subgroup: string | null }) {
  if (!input.date) throw new AppError("Choose the stock take date.");
  const open = await tx.select({ no: schema.stockTakes.no }).from(schema.stockTakes)
    .where(and(eq(schema.stockTakes.orgId, orgId), eq(schema.stockTakes.status, "COUNTING")));
  if (open.length) throw new AppError(`Stock take ${open[0].no} is still being counted. Post or cancel it first.`);
  const no = await nextNo(tx, orgId, "stockTake");
  const [take] = await tx.insert(schema.stockTakes).values({
    orgId, no, date: input.date, description: input.description.trim(), subgroup: input.subgroup || null, createdByName: userName,
  }).returning();
  const sub = input.subgroup ? sql`and i.subgroup = ${input.subgroup}` : sql``;
  await tx.execute(sql`
    insert into stock_take_lines (org_id, stock_take_id, item_id, batch, expiry, system_qty)
    select ${orgId}, ${take.id}, m.item_id, m.batch, m.expiry, sum(case when m.io = 'IN' then m.qty else -m.qty end)
    from stock_movements m join items i on i.id = m.item_id
    where m.org_id = ${orgId} and m.posted and not i.blocked ${sub}
    group by m.item_id, m.batch, m.expiry
    having sum(case when m.io = 'IN' then m.qty else -m.qty end) <> 0`);
  return take;
}

async function openTake(ex: Executor, orgId: string, takeId: string) {
  const [take] = await ex.select().from(schema.stockTakes).where(and(eq(schema.stockTakes.orgId, orgId), eq(schema.stockTakes.id, takeId)));
  if (!take) throw new AppError("This stock take no longer exists.");
  if (take.status !== "COUNTING") throw new AppError(`Stock take ${take.no} is ${take.status === "POSTED" ? "posted" : "cancelled"} and cannot be changed.`);
  return take;
}

/** counted: pieces, or null to clear a count. */
export async function saveCounts(ex: Executor, orgId: string, takeId: string, counts: { lineId: string; counted: number | null }[], userName: string) {
  await openTake(ex, orgId, takeId);
  for (const c of counts) {
    if (c.counted != null && !(c.counted >= 0)) throw new AppError("Counted quantities cannot be negative.");
    await ex.update(schema.stockTakeLines)
      .set({ countedQty: c.counted == null ? null : round4(c.counted), countedByName: c.counted == null ? null : userName })
      .where(and(eq(schema.stockTakeLines.orgId, orgId), eq(schema.stockTakeLines.stockTakeId, takeId), eq(schema.stockTakeLines.id, c.lineId)));
  }
  return counts.length;
}

export async function addFoundBatch(ex: Executor, orgId: string, takeId: string, input: { itemId: string; batch: string; expiry: string; counted: number }, userName: string) {
  await openTake(ex, orgId, takeId);
  if (!input.itemId) throw new AppError("Choose an item.");
  const batch = input.batch.trim().toUpperCase();
  if (!batch) throw new AppError("Enter the batch number.");
  const expiry = parseExpiry(input.expiry);
  if (expiry === null) throw new AppError("Expiry must be a month, for example 01/2028.");
  if (!(input.counted > 0)) throw new AppError("Enter the counted quantity.");
  const [dup] = await ex.select({ id: schema.stockTakeLines.id }).from(schema.stockTakeLines).where(and(
    eq(schema.stockTakeLines.stockTakeId, takeId), eq(schema.stockTakeLines.itemId, input.itemId),
    eq(schema.stockTakeLines.batch, batch), eq(schema.stockTakeLines.expiry, expiry)));
  if (dup) throw new AppError("That batch is already on the count sheet. Enter its count there.");
  await ex.insert(schema.stockTakeLines).values({
    orgId, stockTakeId: takeId, itemId: input.itemId, batch, expiry, systemQty: 0, countedQty: round4(input.counted), countedByName: userName,
  });
}

/** Lines not yet counted are set to their system quantity (no variance). */
export async function fillUncounted(ex: Executor, orgId: string, takeId: string, userName: string) {
  await openTake(ex, orgId, takeId);
  await ex.execute(sql`update stock_take_lines set counted_qty = system_qty, counted_by_name = ${userName}
    where org_id = ${orgId} and stock_take_id = ${takeId} and counted_qty is null`);
}

/**
 * Post a stock take. Each variance (counted - system at snapshot) is applied to the live batch balance,
 * so movements since the snapshot are kept. Surplus comes IN at the current average (average unchanged);
 * shortage goes OUT, never below zero.
 */
export async function postStockTake(tx: Executor, orgId: string, takeId: string, postedByName: string) {
  const take = await openTake(tx, orgId, takeId);
  await assertPeriodOpen(tx, orgId, take.date);
  const lines = await tx.select().from(schema.stockTakeLines).where(eq(schema.stockTakeLines.stockTakeId, takeId));
  const uncounted = lines.filter((l) => l.countedQty == null).length;
  if (uncounted) throw new AppError(`${uncounted} line${uncounted === 1 ? " is" : "s are"} not counted. Count them or fill them with the system quantity.`);
  const varied = lines.filter((l) => Math.abs(Number(l.countedQty) - l.systemQty) > 1e-9);
  const items = await lockItems(tx, orgId, varied.map((l) => l.itemId));
  const live = new Map<string, number>();
  for (const itemId of items.keys()) {
    for (const b of await batchBalances(tx, orgId, itemId)) live.set(`${itemId}|${b.batch}|${b.expiry}`, b.qty);
  }
  const now = new Date();
  let n = 0;
  for (const l of varied) {
    const item = items.get(l.itemId)!;
    const variance = round4(Number(l.countedQty) - l.systemQty);
    const have = live.get(`${l.itemId}|${l.batch}|${l.expiry}`) ?? 0;
    const qty = variance > 0 ? variance : Math.min(-variance, Math.max(0, have));
    if (!(qty > 0)) continue;
    const unitCost = unitCostOf(item);
    await insertMovements(tx, orgId, [{
      date: take.date, itemId: l.itemId, io: variance > 0 ? "IN" : "OUT", qty: round4(qty), pw: "P", unitCost,
      total: round2(qty * unitCost), batch: l.batch, expiry: l.expiry, docType: "STOCK_TAKE", docId: take.id, docNo: take.no,
      reference: take.no, note: take.description, userName: postedByName, posted: true, postedByName, postedAt: now,
    }]);
    n++;
  }
  await tx.update(schema.stockTakes).set({ status: "POSTED", postedByName, postedAt: now }).where(eq(schema.stockTakes.id, take.id));
  return n;
}

export async function cancelStockTake(ex: Executor, orgId: string, takeId: string) {
  await openTake(ex, orgId, takeId);
  await ex.update(schema.stockTakes).set({ status: "CANCELLED" }).where(eq(schema.stockTakes.id, takeId));
}
