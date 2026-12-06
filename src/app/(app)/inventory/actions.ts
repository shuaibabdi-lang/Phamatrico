"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { PriceFormula } from "@/db/schema";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { getCompany } from "@/lib/company";
import {
  addFoundBatch, applyFormulaToAll, cancelStockTake, createStockTake, fillUncounted, generateItemCode, itemsWithHistory,
  postJournals, postStockTake, saveCounts, saveItem, saveJournal, type ItemInput, type JournalInput,
} from "@/lib/inventory-posting";

/* ---------- Items ---------- */

export async function suggestItemCode(name: string) {
  const user = await requireAction("inv-setup");
  return generateItemCode(db, user.orgId, name);
}

export async function saveItemAction(input: ItemInput, id?: string, lock = false) {
  return run(async () => {
    const user = lock ? await requireAction("stock-mgr", "inv-setup") : await requireAction("inv-setup");
    const r = await db.transaction((tx) => saveItem(tx, user.orgId, input, id, lock));
    return { message: r.created ? `Item added with code ${r.code}.` : "Item updated." };
  });
}

export async function blockItems(ids: string[], blocked: boolean) {
  return run(async () => {
    const user = await requireAction("inv-setup");
    if (!ids.length) throw new AppError("Select the items first.");
    await db.update(schema.items).set({ blocked })
      .where(and(eq(schema.items.orgId, user.orgId), inArray(schema.items.id, ids)));
    return { message: `${ids.length} item(s) ${blocked ? "blocked" : "unblocked"}.` };
  });
}

export async function deleteItems(ids: string[]) {
  return run(async () => {
    const user = await requireAction("inv-setup");
    if (!ids.length) throw new AppError("Select the items to delete first.");
    const used = await itemsWithHistory(db, user.orgId, ids);
    if (used.size) {
      const codes = await db.select({ code: schema.items.code }).from(schema.items).where(inArray(schema.items.id, [...used]));
      throw new AppError(`${codes.map((c) => c.code).join(", ")}: item has stock movements; block it instead.`);
    }
    await db.delete(schema.items).where(and(eq(schema.items.orgId, user.orgId), inArray(schema.items.id, ids)));
    return { message: `${ids.length} item(s) deleted.` };
  });
}

export async function toggleInclusive(id: string, inclusive: boolean) {
  return run(async () => {
    const user = await requireAction("stock-mgr");
    await db.update(schema.items).set({ inclusive }).where(and(eq(schema.items.orgId, user.orgId), eq(schema.items.id, id)));
  });
}

/* ---------- Price formula ---------- */

export async function savePriceFormula(f: PriceFormula) {
  return run(async () => {
    const user = await requireAction("price-formula");
    const basis = f.basis === "last" ? "last" : "avg";
    const minX = Number(f.minX), wsX = Number(f.wsX), maxX = Number(f.maxX);
    if (!(minX > 0) || !(wsX > 0) || !(maxX > 0)) throw new AppError("Enter a factor above zero for minimum, wholesale and maximum.");
    const formula = { basis, minX, wsX, maxX } as PriceFormula;
    const n = await db.transaction(async (tx) => {
      await tx.update(schema.companyProfiles).set({ priceFormula: formula }).where(eq(schema.companyProfiles.orgId, user.orgId));
      return applyFormulaToAll(tx, user.orgId, formula);
    });
    return { message: `Formula saved. ${n} item(s) priced.` };
  });
}

/* ---------- Inventory journals ---------- */

export async function saveJournalAction(input: JournalInput, id?: string) {
  return run(async () => {
    const user = await requireAction("inv-journal");
    const no = await db.transaction((tx) => saveJournal(tx, user.orgId, user.display, input, id));
    return { message: id ? `Journal ${no} updated.` : `Journal ${no} created.` };
  });
}

export async function deleteJournals(ids: string[]) {
  return run(async () => {
    const user = await requireAction("inv-journal");
    if (!ids.length) throw new AppError("Select a journal to delete first.");
    const rows = await db.select().from(schema.stockMovements).where(and(
      eq(schema.stockMovements.orgId, user.orgId), inArray(schema.stockMovements.id, ids),
      inArray(schema.stockMovements.docType, ["EXPIRED", "EXCESS"])));
    const drafts = rows.filter((r) => !r.posted);
    if (!drafts.length) throw new AppError("Posted journals cannot be deleted.");
    await db.delete(schema.stockMovements).where(inArray(schema.stockMovements.id, drafts.map((r) => r.id)));
    const kept = rows.length - drafts.length;
    return { message: kept ? `${drafts.length} deleted. ${kept} posted journal(s) were kept.` : `${drafts.length} deleted.` };
  });
}

export async function postJournalsAction(ids: string[], v: Verification) {
  return run(async () => {
    const user = await requireAction("inv-journal");
    if (!ids.length) throw new AppError("Select an unposted journal to post.");
    const by = await verifyPoster(user, v, `post ${ids.length} journal(s)`);
    const formula = (await getCompany(user.orgId)).priceFormula;
    const n = await db.transaction((tx) => postJournals(tx, user.orgId, ids, by, formula));
    return { message: `Posted ${n} journal(s).` };
  });
}

/* ---------- Stock take ---------- */

export async function createStockTakeAction(input: { date: string; description: string; subgroup: string | null }) {
  return run<{ id: string }>(async () => {
    const user = await requireAction("st-mgr");
    const take = await db.transaction((tx) => createStockTake(tx, user.orgId, user.display, input));
    return { message: `Stock take ${take.no} started. Counters can enter counts in Stock Take Entry.`, data: { id: take.id } };
  });
}

export async function saveCountsAction(takeId: string, counts: { lineId: string; counted: number | null }[]) {
  return run(async () => {
    const user = await requireAction("st-entry", "st-mgr");
    const n = await db.transaction((tx) => saveCounts(tx, user.orgId, takeId, counts, user.display));
    return { message: `${n} count(s) saved.` };
  });
}

export async function addFoundBatchAction(takeId: string, input: { itemId: string; batch: string; expiry: string; counted: number }) {
  return run(async () => {
    const user = await requireAction("st-entry", "st-mgr");
    await addFoundBatch(db, user.orgId, takeId, input, user.display);
    return { message: "Batch added to the count sheet." };
  });
}

export async function fillUncountedAction(takeId: string) {
  return run(async () => {
    const user = await requireAction("st-entry", "st-mgr");
    await fillUncounted(db, user.orgId, takeId, user.display);
    return { message: "Uncounted lines were set to the system quantity." };
  });
}

export async function postStockTakeAction(takeId: string, v: Verification) {
  return run(async () => {
    const user = await requireAction("st-mgr");
    const [take] = await db.select().from(schema.stockTakes).where(and(eq(schema.stockTakes.orgId, user.orgId), eq(schema.stockTakes.id, takeId)));
    if (!take) throw new AppError("This stock take no longer exists.");
    const by = await verifyPoster(user, v, `post stock take ${take.no}`);
    const n = await db.transaction((tx) => postStockTake(tx, user.orgId, takeId, by));
    return { message: `Stock take ${take.no} posted. ${n} adjustment(s) written to stock.` };
  });
}

export async function cancelStockTakeAction(takeId: string) {
  return run(async () => {
    const user = await requireAction("st-mgr");
    await cancelStockTake(db, user.orgId, takeId);
    return { message: "Stock take cancelled. Nothing was written to stock." };
  });
}
