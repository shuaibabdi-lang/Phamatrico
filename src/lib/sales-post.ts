import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { schema, type Executor, type Tx } from "@/db";
import type { SalesKind } from "@/db/schema";
import { AppError } from "./errors";
import { ksh, nowHM, num, pcsPer, round2, round4, termDays } from "./format";
import { nextNo } from "./numbering";
import { assertPeriodOpen } from "./company";
import { allocateFifo, batchBalances, insertMovements, lockItems, shortageMessage, unitCostOf, type MovementInput } from "./stock";
import { customerCreditCheck } from "./balances";
import { MODULES, docAmount, isBelowMin, splitLine, type DocPayload } from "./sales-core";

export type Actor = { orgId: string; display: string };
const D = schema.salesDocs;
const L = schema.salesDocLines;

export async function loadDoc(ex: Executor, orgId: string, id: string) {
  const [doc] = await ex.select().from(D).where(and(eq(D.orgId, orgId), eq(D.id, id)));
  if (!doc) throw new AppError("This document no longer exists.");
  const lines = await ex.select().from(L).where(eq(L.docId, id)).orderBy(L.lineNo);
  return { doc, lines };
}

/* ---------- Source lines for credit notes and delivery notes ---------- */

/** Pieces already taken from each source invoice line by posted credit notes (paid qty) or delivery notes (qty + bonus). */
export async function usedFromSource(ex: Executor, orgId: string, kind: "CREDIT_NOTE" | "DELIVERY_NOTE", sourceLineIds: string[], excludeDocId?: string | null) {
  if (!sourceLineIds.length) return new Map<string, number>();
  const rows = await ex.execute<{ source_line_id: string; pcs: string }>(sql`
    select l.source_line_id, sum((l.qty + ${kind === "DELIVERY_NOTE" ? sql`l.bonus` : sql`0`}) * case when l.pw = 'P' then 1 else greatest(l.pack_size, 1) end) as pcs
    from sales_doc_lines l join sales_docs d on d.id = l.doc_id
    where d.org_id = ${orgId} and d.kind = ${kind} and d.status = 'POSTED' and l.source_line_id in ${sourceLineIds}
      ${excludeDocId ? sql`and d.id <> ${excludeDocId}` : sql``}
    group by l.source_line_id`);
  return new Map(rows.map((r) => [r.source_line_id, round4(Number(r.pcs))]));
}

/** Open pieces on each posted invoice line for returns (paid qty) or deliveries (qty + bonus). */
export async function openSourceLines(ex: Executor, orgId: string, kind: "CREDIT_NOTE" | "DELIVERY_NOTE", invoiceId: string, excludeDocId?: string | null) {
  const { doc, lines } = await loadDoc(ex, orgId, invoiceId);
  if (doc.status !== "POSTED" || (doc.kind !== "CASH_INV" && doc.kind !== "SALES_INV")) throw new AppError("Choose a posted cash or sales invoice.");
  const used = await usedFromSource(ex, orgId, kind, lines.map((l) => l.id), excludeDocId);
  return {
    doc,
    lines: lines.map((l) => {
      const per = pcsPer(l.pw, l.packSize);
      const total = round4((l.qty + (kind === "DELIVERY_NOTE" ? l.bonus : 0)) * per);
      return { ...l, totalPieces: total, openPieces: Math.max(0, round4(total - (used.get(l.id) ?? 0))) };
    }),
  };
}

/* ---------- Save (draft) ---------- */

export async function saveDoc(tx: Tx, actor: Actor, kind: SalesKind, id: string | null, p: DocPayload) {
  const conf = MODULES[kind];
  if (!p.date) throw new AppError("Choose the document date.");
  await assertPeriodOpen(tx, actor.orgId, p.date);

  let existing: typeof D.$inferSelect | undefined;
  if (id) {
    existing = (await loadDoc(tx, actor.orgId, id)).doc;
    if (existing.kind !== kind) throw new AppError("This document belongs to another module.");
    if (existing.status === "POSTED") {
      throw new AppError(kind === "QUOTE" ? "This quotation is already posted and locked." : kind === "CASH_INV" || kind === "SALES_INV" ? "This invoice is posted and cannot be edited." : `This ${conf.single} is already posted.`);
    }
  }

  // Customer rules per module
  let customer: typeof schema.customers.$inferSelect | undefined;
  if (p.customerId) {
    [customer] = await tx.select().from(schema.customers).where(and(eq(schema.customers.orgId, actor.orgId), eq(schema.customers.id, p.customerId)));
    if (!customer) throw new AppError("Choose a customer from the list.");
  }
  if (kind === "QUOTE") {
    if (!customer && !p.customerName.trim()) {
      throw new AppError("Choose a registered customer or enter a non-registered customer name, and add at least one inventory item.");
    }
    if (!p.lines.length) throw new AppError("Choose a registered customer or enter a non-registered customer name, and add at least one inventory item.");
  } else {
    if (!customer) throw new AppError(kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? "Pick the source invoice first." : "Choose a customer from the list.");
    if (kind === "CASH_INV" && customer.customerType !== "cash") throw new AppError("This is a sales (credit) customer. Create the invoice in Sales Invoice.");
    if (kind === "SALES_INV" && customer.customerType !== "sales") throw new AppError("This is a cash customer. Create the invoice in Cash Invoice.");
    if (!p.lines.length) {
      throw new AppError(kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? "Add at least one line before saving." : "Add at least one item.");
    }
  }

  // Lines: validate numbers and load items
  const itemIds = [...new Set(p.lines.map((l) => l.itemId))];
  const items = await tx.select().from(schema.items).where(and(eq(schema.items.orgId, actor.orgId), inArray(schema.items.id, itemIds)));
  const byId = new Map(items.map((i) => [i.id, i]));
  p.lines.forEach((l, i) => {
    if (!byId.has(l.itemId)) throw new AppError(`Line ${i + 1}: the item no longer exists.`);
    if (!(l.qty > 0)) throw new AppError(`Line ${i + 1}: enter a quantity above zero.`);
    if (l.bonus < 0 || l.price < 0) throw new AppError(`Line ${i + 1}: price and bonus cannot be negative.`);
    if (l.discPct < 0 || l.discPct > 100 || l.vatPct < 0 || l.vatPct > 100) throw new AppError(`Line ${i + 1}: Disc% and VAT% must be between 0 and 100.`);
    if ((kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE") && !l.sourceLineId) throw new AppError(`Line ${i + 1} no longer matches its sales document.`);
  });

  // Credit and delivery notes: quantities against the source invoice lines, all from one customer
  if (kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE") await checkSourceQty(tx, actor.orgId, kind, id, p, customer!.id);

  const amount = kind === "DELIVERY_NOTE" ? 0 : docAmount(p.lines);
  if (kind === "CASH_INV" && p.tendered != null && p.tendered + 0.005 < amount) {
    throw new AppError(`Amount tendered (${ksh(p.tendered)}) is less than the invoice total (${ksh(amount)}).`);
  }

  const values = {
    date: p.date,
    customerId: customer?.id ?? null,
    customerName: customer?.name ?? p.customerName.trim().toUpperCase(),
    salesRep: p.salesRep, reference: p.reference, orderNo: p.orderNo,
    payTerm: kind === "QUOTE" || kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? (customer?.payTerm ?? p.payTerm) : p.payTerm || customer?.payTerm || "Cash on Delivery",
    pricing: p.pricing, cuNo: p.cuNo, method: p.method,
    tendered: kind === "CASH_INV" ? p.tendered : null,
    amount, expiry: kind === "QUOTE" ? p.expiry || null : null,
    comments: p.comments, reason: p.reason, deliveredBy: p.deliveredBy,
    sourceDocId: p.sourceDocId,
  };

  let docId = id;
  let no = existing?.no;
  if (existing) {
    await tx.update(D).set(values).where(eq(D.id, existing.id));
    await tx.delete(L).where(eq(L.docId, existing.id));
  } else {
    no = await nextNo(tx, actor.orgId, kind);
    const [row] = await tx.insert(D).values({ ...values, orgId: actor.orgId, kind, no, createdByName: actor.display }).returning({ id: D.id });
    docId = row.id;
  }
  await tx.insert(L).values(p.lines.map((l, i) => {
    const it = byId.get(l.itemId)!;
    return {
      orgId: actor.orgId, docId: docId!, lineNo: i + 1, itemId: it.id, code: it.code, name: it.description,
      packSize: Number(it.packSize) || 1, pw: l.pw, qty: round4(l.qty), bonus: round4(l.bonus || 0), price: round4(l.price),
      discPct: l.discPct, vatPct: l.vatPct, requested: l.requested ?? null, rx: l.rx ?? "",
      batch: l.batch ?? "", expiry: l.expiry ?? "", sourceLineId: l.sourceLineId ?? null,
    };
  }));
  return { id: docId!, no: no! };
}

async function checkSourceQty(tx: Executor, orgId: string, kind: "CREDIT_NOTE" | "DELIVERY_NOTE", docId: string | null, p: { lines: DocPayload["lines"] }, customerId: string) {
  const srcIds = [...new Set(p.lines.map((l) => l.sourceLineId!))];
  const src = await tx.select({ line: L, doc: D }).from(L).innerJoin(D, eq(D.id, L.docId))
    .where(and(eq(L.orgId, orgId), inArray(L.id, srcIds)));
  const byId = new Map(src.map((s) => [s.line.id, s]));
  const used = await usedFromSource(tx, orgId, kind, srcIds, docId);
  const taking = new Map<string, number>();
  p.lines.forEach((l, i) => {
    const s = byId.get(l.sourceLineId!);
    if (!s || s.doc.status !== "POSTED" || s.line.itemId !== l.itemId) throw new AppError(`Line ${i + 1} no longer matches its sales document.`);
    if (s.doc.customerId !== customerId) throw new AppError("Choose documents of the same customer only.");
    const per = pcsPer(s.line.pw, s.line.packSize);
    const total = round4((s.line.qty + (kind === "DELIVERY_NOTE" ? s.line.bonus : 0)) * per);
    const pieces = round4((l.qty + (kind === "DELIVERY_NOTE" ? l.bonus : 0)) * pcsPer(l.pw, s.line.packSize));
    const after = round4((taking.get(s.line.id) ?? 0) + pieces);
    taking.set(s.line.id, after);
    const open = round4(total - (used.get(s.line.id) ?? 0));
    if (after > open + 1e-6) {
      throw new AppError(`Line ${i + 1} (${s.line.code}): only ${num(open / pcsPer(l.pw, s.line.packSize))} ${l.pw} is open for this batch.`);
    }
  });
}

/* ---------- Pre-post checks shared by the action (before verification) and the posting transaction ---------- */

export async function invoiceChecks(ex: Executor, orgId: string, docId: string) {
  const { doc, lines } = await loadDoc(ex, orgId, docId);
  if (doc.status === "POSTED") throw new AppError(postedMessage(doc.kind));
  if (!lines.length) throw new AppError("Add at least one item.");
  let belowMin = false;
  if (doc.kind === "CASH_INV" || doc.kind === "SALES_INV") {
    // A cash invoice paid in full at the counter adds nothing to the customer's balance, so credit control does not apply.
    const paidNow = doc.kind === "CASH_INV" && doc.tendered != null && Math.round(Number(doc.tendered) * 100) >= Math.round(Number(doc.amount) * 100);
    if (!paidNow) {
      try {
        await customerCreditCheck(ex, orgId, doc.customerId!, doc.amount, termDays(doc.payTerm) > 0);
      } catch (e) {
        if (doc.kind === "CASH_INV" && e instanceof AppError) {
          throw new AppError(`${e.message} If the customer is paying now, enter the amount tendered under More Invoice Header Details.`);
        }
        throw e;
      }
    }
    const items = await ex.select().from(schema.items).where(and(eq(schema.items.orgId, orgId), inArray(schema.items.id, lines.map((l) => l.itemId))));
    const byId = new Map(items.map((i) => [i.id, i]));
    belowMin = lines.some((l) => isBelowMin(l, { minPrice: byId.get(l.itemId)?.minPrice ?? 0, packSize: byId.get(l.itemId)?.packSize ?? 1 }));
  }
  return { doc, lines, belowMin };
}

export function postedMessage(kind: SalesKind) {
  if (kind === "QUOTE") return "This quotation is already posted and locked.";
  if (kind === "CASH_INV" || kind === "SALES_INV") return "This invoice is posted and cannot be edited.";
  return `This ${MODULES[kind].single} is already posted.`;
}

/* ---------- Post ---------- */

export async function postDoc(tx: Tx, actor: Actor, docId: string, postedBy: string) {
  // Lock the document row so it cannot be posted twice.
  const [locked] = await tx.select().from(D).where(and(eq(D.orgId, actor.orgId), eq(D.id, docId))).for("update");
  if (!locked) throw new AppError("This document no longer exists.");
  const { doc, lines } = await invoiceChecks(tx, actor.orgId, docId); // re-runs credit control inside the transaction
  await assertPeriodOpen(tx, actor.orgId, doc.date);
  const time = nowHM();
  const done = { status: "POSTED" as const, postedByName: postedBy, postedAt: new Date(), time };

  if (doc.kind === "QUOTE") {
    await tx.update(D).set(done).where(eq(D.id, doc.id));
    return doc;
  }

  if (doc.kind === "DELIVERY_NOTE" || doc.kind === "CREDIT_NOTE") {
    await checkSourceQty(tx, actor.orgId, doc.kind, doc.id, { lines }, doc.customerId!);
  }

  if (doc.kind === "CREDIT_NOTE") {
    const items = await lockItems(tx, actor.orgId, lines.map((l) => l.itemId));
    const moves: MovementInput[] = [];
    for (const l of lines) {
      const it = items.get(l.itemId)!;
      const pieces = round4(l.qty * pcsPer(l.pw, l.packSize));
      const uc = unitCostOf(it);
      await tx.update(L).set({ unitCost: uc }).where(eq(L.id, l.id));
      moves.push({
        date: doc.date, itemId: l.itemId, io: "IN", qty: pieces, pw: l.pw, unitCost: uc, total: round2(pieces * uc), price: l.price,
        batch: l.batch, expiry: l.expiry, docType: "CREDIT_NOTE", docId: doc.id, docNo: doc.no, partyName: doc.customerName,
        userName: doc.createdByName, posted: true, postedByName: postedBy, postedAt: new Date(),
      });
    }
    await insertMovements(tx, actor.orgId, moves);
    await tx.update(D).set({ ...done, amount: docAmount(lines) }).where(eq(D.id, doc.id));
    return doc;
  }

  if (doc.kind === "DELIVERY_NOTE") {
    await tx.update(D).set(done).where(eq(D.id, doc.id));
    return doc;
  }

  // Cash and sales invoices: FIFO issue across lines, split lines per batch, OUT movements.
  const items = await lockItems(tx, actor.orgId, lines.map((l) => l.itemId));
  const batchCache = new Map<string, Awaited<ReturnType<typeof batchBalances>>>();
  const used = new Map<string, Map<string, number>>();
  const errors: string[] = [];
  const plan: { line: typeof lines[number]; parts: { batch: string; expiry: string; qty: number }[] }[] = [];
  for (const l of lines) {
    const it = items.get(l.itemId)!;
    if (!batchCache.has(l.itemId)) batchCache.set(l.itemId, await batchBalances(tx, actor.orgId, l.itemId));
    if (!used.has(l.itemId)) used.set(l.itemId, new Map());
    const need = round4((l.qty + l.bonus) * pcsPer(l.pw, l.packSize));
    const { parts, short } = allocateFifo(batchCache.get(l.itemId)!, need, used.get(l.itemId)!);
    if (short > 0) errors.push(shortageMessage(it.description, need, short, l.pw, l.packSize));
    plan.push({ line: l, parts });
  }
  if (errors.length) throw new AppError(errors.join(" "));

  await tx.delete(L).where(eq(L.docId, doc.id));
  const moves: MovementInput[] = [];
  let lineNo = 0;
  for (const { line: l, parts } of plan) {
    const it = items.get(l.itemId)!;
    const uc = unitCostOf(it);
    const pieces = splitLine(l, l.packSize, parts);
    for (const piece of pieces) {
      await tx.insert(L).values({
        orgId: actor.orgId, docId: doc.id, lineNo: ++lineNo, itemId: l.itemId, code: l.code, name: l.name, packSize: l.packSize,
        pw: l.pw, qty: piece.qty, bonus: piece.bonus, price: l.price, discPct: l.discPct, vatPct: l.vatPct,
        requested: piece.requested, rx: l.rx, batch: piece.batch, expiry: piece.expiry, unitCost: uc,
      });
      moves.push({
        date: doc.date, itemId: l.itemId, io: "OUT", qty: piece.pieces, pw: l.pw, unitCost: uc, total: round2(piece.pieces * uc),
        price: l.price, batch: piece.batch, expiry: piece.expiry, docType: MODULES[doc.kind].docType!, docId: doc.id, docNo: doc.no,
        partyName: doc.customerName, userName: doc.createdByName, posted: true, postedByName: postedBy, postedAt: new Date(),
      });
    }
  }
  await insertMovements(tx, actor.orgId, moves);
  await tx.update(D).set(done).where(eq(D.id, doc.id));
  return doc;
}

/* ---------- Delete drafts ---------- */

export async function deleteDrafts(tx: Tx, orgId: string, kind: SalesKind, ids: string[]) {
  const docs = await tx.select().from(D).where(and(eq(D.orgId, orgId), eq(D.kind, kind), inArray(D.id, ids)));
  if (docs.some((d) => d.status === "POSTED")) {
    throw new AppError(kind === "QUOTE" ? "This quotation has been posted and cannot be deleted." : kind === "CASH_INV" || kind === "SALES_INV" ? "Posted invoices cannot be deleted." : "Posted documents cannot be deleted. Tick drafts only.");
  }
  // Drafts referenced by other documents keep their reference as text only.
  await tx.update(D).set({ sourceDocId: null }).where(and(eq(D.orgId, orgId), inArray(D.sourceDocId, ids), ne(D.status, "POSTED")));
  await tx.delete(D).where(and(eq(D.orgId, orgId), inArray(D.id, docs.map((d) => d.id))));
  return docs;
}
