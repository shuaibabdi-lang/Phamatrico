import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { schema, type Executor } from "@/db";
import type { BatchSplit, PriceFormula } from "@/db/schema";
import { AppError } from "./errors";
import { lineMath, nowHM, num, round2, round4 } from "./format";
import { assertPeriodOpen, DEFAULT_FORMULA } from "./company";
import { supplierCreditCheck } from "./balances";
import { applyReceiptCost, batchBalances, insertMovements, lockItems, unitCostOf, type MovementInput } from "./stock";

const P = schema.purchaseDocs;
const L = schema.purchaseDocLines;

export async function priceFormulaOf(ex: Executor, orgId: string): Promise<PriceFormula> {
  const [p] = await ex.select({ f: schema.companyProfiles.priceFormula }).from(schema.companyProfiles).where(eq(schema.companyProfiles.orgId, orgId));
  return { ...DEFAULT_FORMULA, ...(p?.f ?? {}) };
}

/** Pieces received on a supplier invoice line (bonus packs included). */
export const receivedPieces = (l: { qty: number; bonus: number; packSize: number }) =>
  round4((Number(l.qty) + Number(l.bonus)) * (Number(l.packSize) > 0 ? Number(l.packSize) : 1));

/** Cost of a supplier line excl. VAT, bonus free; spread per piece including bonus. */
export function receiptUnitCost(l: { qty: number; bonus: number; packSize: number; price: number; discPct: number }) {
  const cost = round2(Number(l.qty) * Number(l.price) * (1 - Number(l.discPct) / 100));
  const recv = receivedPieces(l);
  return { cost, recv, unit: recv > 0 ? cost / recv : 0 };
}

export function checkBatches(l: { qty: number; bonus: number; packSize: number; batches: BatchSplit[]; code: string }, i: number) {
  const recv = receivedPieces(l);
  const sum = round4(l.batches.reduce((s, b) => s + Number(b.qty), 0));
  if (Math.abs(sum - recv) > 1e-6) throw new AppError(`Line ${i + 1} (${l.code}): the batches must add up to ${num(recv)} before it can be posted.`);
  for (const b of l.batches) {
    if (!b.batch.trim()) throw new AppError(`Line ${i + 1} (${l.code}): enter the batch number.`);
    if (!b.expiry) throw new AppError(`Line ${i + 1} (${l.code}): choose the expiry date.`);
  }
}

/** Post a supplier invoice: stock IN per batch, weighted average cost, formula prices. One transaction. */
export async function postSupplierInvoiceTx(tx: Executor, orgId: string, docId: string, postedBy: string) {
  const [doc] = await tx.select().from(P).where(and(eq(P.orgId, orgId), eq(P.id, docId), eq(P.kind, "SUP_INV"))).for("update");
  if (!doc) throw new AppError("Supplier invoice not found.");
  if (doc.status === "POSTED") throw new AppError("This invoice is posted and cannot be edited.");
  await assertPeriodOpen(tx, orgId, doc.date);
  const lines = await tx.select().from(L).where(eq(L.docId, docId)).orderBy(asc(L.lineNo));
  if (!lines.length) throw new AppError("Add at least one item.");
  lines.forEach((l, i) => checkBatches(l, i));
  if (doc.supplierId) await supplierCreditCheck(tx, orgId, doc.supplierId, doc.amount);

  const items = await lockItems(tx, orgId, lines.map((l) => l.itemId));
  const formula = await priceFormulaOf(tx, orgId);
  const state = new Map<string, { q: number; avg: number }>();
  const moves: MovementInput[] = [];
  const now = new Date();
  for (const l of lines) {
    const item = items.get(l.itemId);
    if (!item) throw new AppError(`Item ${l.code} no longer exists.`);
    const { cost, recv, unit } = receiptUnitCost(l);
    await applyReceiptCost(tx, item, recv, unit, formula, state);
    let spent = 0;
    l.batches.forEach((b, i) => {
      const last = i === l.batches.length - 1;
      const total = last ? round2(cost - spent) : round2(Number(b.qty) * unit);
      spent = round2(spent + total);
      moves.push({
        date: doc.date, itemId: l.itemId, io: "IN", qty: round4(Number(b.qty)), pw: "W", unitCost: round4(unit), total,
        price: Number(l.price), batch: b.batch, expiry: b.expiry, docType: "PURCHASE", docId: doc.id, docNo: doc.no,
        reference: doc.reference, partyName: doc.supplierName, userName: doc.createdByName,
        posted: true, postedByName: postedBy, postedAt: now,
      });
    });
    await tx.update(L).set({ unitCost: round4(unit) }).where(eq(L.id, l.id));
  }
  await insertMovements(tx, orgId, moves);
  await tx.update(P).set({ status: "POSTED", postedByName: postedBy, postedAt: now, time: nowHM() }).where(eq(P.id, doc.id));
  return doc;
}

/* ---------- Goods returned ---------- */

export type ReturnableBatch = { batch: string; expiry: string; received: number; returned: number; onHand: number; open: number };
export type ReturnableLine = {
  sourceLineId: string; invoiceId: string; invoiceNo: string; invoiceDate: string; reference: string;
  itemId: string; code: string; name: string; packSize: number; pricePerPiece: number; discPct: number; vatPct: number;
  batches: ReturnableBatch[];
};

const key = (lineId: string, batch: string, expiry: string) => `${lineId}|${batch}|${expiry}`;

/** Batches of posted supplier invoices of one supplier that can still be returned (in pieces). */
export async function returnableLines(ex: Executor, orgId: string, supplierId: string, sourceLineIds?: string[]): Promise<ReturnableLine[]> {
  const src = await ex
    .select({ line: L, doc: P })
    .from(L).innerJoin(P, eq(P.id, L.docId))
    .where(and(eq(P.orgId, orgId), eq(P.supplierId, supplierId), eq(P.kind, "SUP_INV"), eq(P.status, "POSTED"),
      sourceLineIds?.length ? inArray(L.id, sourceLineIds) : undefined))
    .orderBy(asc(P.date), asc(P.no), asc(L.lineNo));
  if (!src.length) return [];
  const returnedRows = await ex
    .select({ sourceLineId: L.sourceLineId, batch: L.batch, expiry: L.expiry, qty: L.qty })
    .from(L).innerJoin(P, eq(P.id, L.docId))
    .where(and(eq(P.orgId, orgId), eq(P.kind, "GOODS_RET"), eq(P.status, "POSTED"), inArray(L.sourceLineId, src.map((s) => s.line.id))));
  const returned = new Map<string, number>();
  for (const r of returnedRows) {
    const k = key(r.sourceLineId!, r.batch, r.expiry);
    returned.set(k, round4((returned.get(k) ?? 0) + Number(r.qty)));
  }
  const onHandByItem = new Map<string, Map<string, number>>();
  for (const itemId of new Set(src.map((s) => s.line.itemId))) {
    const bb = await batchBalances(ex, orgId, itemId);
    onHandByItem.set(itemId, new Map(bb.map((b) => [b.batch + "|" + b.expiry, b.qty])));
  }
  return src.map(({ line, doc }) => {
    const pack = Number(line.packSize) > 0 ? Number(line.packSize) : 1;
    return {
      sourceLineId: line.id, invoiceId: doc.id, invoiceNo: doc.no, invoiceDate: doc.date, reference: doc.reference,
      itemId: line.itemId, code: line.code, name: line.name, packSize: pack,
      pricePerPiece: round4(Number(line.price) / pack), discPct: line.discPct, vatPct: line.vatPct,
      batches: line.batches.map((b) => {
        const ret = returned.get(key(line.id, b.batch, b.expiry)) ?? 0;
        const oh = onHandByItem.get(line.itemId)?.get(b.batch + "|" + b.expiry) ?? 0;
        return { batch: b.batch, expiry: b.expiry, received: Number(b.qty), returned: ret, onHand: oh, open: round4(Math.max(0, Math.min(Number(b.qty) - ret, oh))) };
      }),
    };
  });
}

type GrLine = { sourceLineId: string | null; batch: string; expiry: string; qty: number; code: string };

/** Each line must still match its source batch and fit what is open, counting earlier lines of the same document. */
export async function checkReturnLines(ex: Executor, orgId: string, supplierId: string, lines: GrLine[]) {
  const src = await returnableLines(ex, orgId, supplierId, lines.map((l) => l.sourceLineId!).filter(Boolean));
  const used = new Map<string, number>();
  lines.forEach((l, i) => {
    const s = src.find((x) => x.sourceLineId === l.sourceLineId);
    const b = s?.batches.find((x) => x.batch === l.batch && x.expiry === l.expiry);
    if (!s || !b) throw new AppError(`Line ${i + 1} (${l.code}) no longer matches its supplier invoice.`);
    if (!(Number(l.qty) > 0)) throw new AppError(`Line ${i + 1} has no quantity.`);
    const k = key(l.sourceLineId!, l.batch, l.expiry);
    const room = round4(b.open - (used.get(k) ?? 0));
    if (Number(l.qty) > room + 1e-9) throw new AppError(`Line ${i + 1} (${l.code}): only ${num(Math.max(0, room))} is open for this batch.`);
    used.set(k, round4((used.get(k) ?? 0) + Number(l.qty)));
  });
}

export async function postGoodsReturnedTx(tx: Executor, orgId: string, docId: string, postedBy: string) {
  const [doc] = await tx.select().from(P).where(and(eq(P.orgId, orgId), eq(P.id, docId), eq(P.kind, "GOODS_RET"))).for("update");
  if (!doc) throw new AppError("Goods returned not found.");
  if (doc.status === "POSTED") throw new AppError("This goods returned is already posted.");
  if (!doc.supplierId) throw new AppError("Choose the supplier invoice to return from.");
  await assertPeriodOpen(tx, orgId, doc.date);
  const lines = await tx.select().from(L).where(eq(L.docId, docId)).orderBy(asc(L.lineNo));
  if (!lines.length) throw new AppError("Add at least one line before posting.");
  const items = await lockItems(tx, orgId, lines.map((l) => l.itemId));
  await checkReturnLines(tx, orgId, doc.supplierId, lines);
  const now = new Date();
  const moves: MovementInput[] = [];
  for (const l of lines) {
    const item = items.get(l.itemId)!;
    const uc = round4(unitCostOf(item));
    moves.push({
      date: doc.date, itemId: l.itemId, io: "OUT", qty: round4(Number(l.qty)), pw: "P", unitCost: uc, total: round2(Number(l.qty) * uc),
      price: Number(l.price), batch: l.batch, expiry: l.expiry, docType: "GOODS_RETURNED", docId: doc.id, docNo: doc.no,
      reference: doc.reference, partyName: doc.supplierName, userName: doc.createdByName, posted: true, postedByName: postedBy, postedAt: now,
    });
    await tx.update(L).set({ unitCost: uc }).where(eq(L.id, l.id));
  }
  await insertMovements(tx, orgId, moves);
  const amount = round2(lines.reduce((s, l) => s + lineMath(Number(l.price), Number(l.qty), l.discPct, l.vatPct).total, 0));
  await tx.update(P).set({ status: "POSTED", amount, postedByName: postedBy, postedAt: now, time: nowHM() }).where(eq(P.id, doc.id));
  return doc;
}

/** True when the supplier has any document, payment or journal (drafts included). */
export async function supplierHasActivity(ex: Executor, orgId: string, supplierId: string) {
  const a = await ex.select({ id: P.id }).from(P).where(and(eq(P.orgId, orgId), eq(P.supplierId, supplierId))).limit(1);
  if (a.length) return true;
  const b = await ex.select({ id: schema.cashTransactions.id }).from(schema.cashTransactions)
    .where(and(eq(schema.cashTransactions.orgId, orgId), eq(schema.cashTransactions.supplierId, supplierId))).limit(1);
  if (b.length) return true;
  const c = await ex.select({ id: schema.partyJournals.id }).from(schema.partyJournals)
    .where(and(eq(schema.partyJournals.orgId, orgId), eq(schema.partyJournals.supplierId, supplierId))).limit(1);
  return c.length > 0;
}

