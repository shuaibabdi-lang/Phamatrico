import "server-only";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SalesKind } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { can } from "@/lib/auth";
import { balanceOf } from "@/lib/balances";
import { addDays, pcsPer, round4, today, vatRateFor } from "@/lib/format";
import { MODULES } from "@/lib/sales-core";
import { onHandMap } from "@/lib/stock";

export type EditorLine = {
  key: string; itemId: string; code: string; name: string; packSize: number; pw: "W" | "P";
  qty: number; bonus: number; price: number; discPct: number; vatPct: number;
  requested: number | null; rx: string; sourceLineId: string | null; batch: string; expiry: string;
  minPrice: number; stock: number; cost: number; sourceNo?: string;
};

export type EditorCustomer = {
  id: string; code: string; name: string; pin: string; creditLimit: number; balance: number; payTerm: string;
  registered: boolean; customerType: string;
} | null;

export type EditorProps = {
  kind: SalesKind; id: string | null; no: string; status: "DRAFT" | "POSTED"; printed: number;
  postedBy: string | null; createdBy: string; time: string | null;
  header: {
    date: string; customerName: string; salesRep: string; reference: string; orderNo: string; payTerm: string;
    pricing: "WHOLESALE" | "RETAIL"; cuNo: string; method: string; tendered: number | null; expiry: string | null;
    comments: string; reason: string; deliveredBy: string; sourceDocId: string | null;
  };
  customer: EditorCustomer; lines: EditorLine[]; reps: string[]; canBelowMin: boolean; notice?: string; sourceNo?: string;
};

async function customerInfo(orgId: string, id: string | null): Promise<EditorCustomer> {
  if (!id) return null;
  const [c] = await db.select().from(schema.customers).where(and(eq(schema.customers.orgId, orgId), eq(schema.customers.id, id)));
  if (!c) return null;
  return {
    id: c.id, code: c.code, name: c.name, pin: c.pin, creditLimit: c.creditLimit, payTerm: c.payTerm, registered: c.registered,
    customerType: c.customerType, balance: await balanceOf(db, "customer", orgId, c.id),
  };
}

async function itemMeta(orgId: string, itemIds: string[]) {
  if (!itemIds.length) return { items: new Map<string, typeof schema.items.$inferSelect>(), stock: new Map<string, number>() };
  const rows = await db.select().from(schema.items).where(and(eq(schema.items.orgId, orgId), inArray(schema.items.id, itemIds)));
  return { items: new Map(rows.map((r) => [r.id, r])), stock: await onHandMap(db, orgId, itemIds) };
}

async function reps(orgId: string) {
  const r = await db.select({ name: schema.salesReps.name }).from(schema.salesReps).where(eq(schema.salesReps.orgId, orgId)).orderBy(sql`lower(${schema.salesReps.name})`);
  return r.map((x) => x.name);
}

const blankHeader = (kind: SalesKind): EditorProps["header"] => ({
  date: today(), customerName: "", salesRep: "", reference: "", orderNo: "", payTerm: "Cash on Delivery", pricing: "WHOLESALE",
  cuNo: "", method: "Cash", tendered: null, expiry: kind === "QUOTE" ? addDays(today(), 30) : null, comments: "", reason: "",
  deliveredBy: "", sourceDocId: null,
});

/** Editor props for an existing document. */
export async function loadEditor(user: CurrentUser, kind: SalesKind, id: string): Promise<EditorProps> {
  const [doc] = await db.select().from(schema.salesDocs).where(and(eq(schema.salesDocs.orgId, user.orgId), eq(schema.salesDocs.id, id)));
  if (!doc || doc.kind !== kind) notFound();
  const lines = await db.select().from(schema.salesDocLines).where(eq(schema.salesDocLines.docId, id)).orderBy(asc(schema.salesDocLines.lineNo));
  const { items, stock } = await itemMeta(user.orgId, lines.map((l) => l.itemId));
  // Source invoice numbers for credit / delivery note lines
  const srcIds = lines.map((l) => l.sourceLineId).filter(Boolean) as string[];
  const srcNo = new Map<string, string>();
  if (srcIds.length) {
    const rows = await db.select({ id: schema.salesDocLines.id, no: schema.salesDocs.no }).from(schema.salesDocLines)
      .innerJoin(schema.salesDocs, eq(schema.salesDocs.id, schema.salesDocLines.docId)).where(inArray(schema.salesDocLines.id, srcIds));
    rows.forEach((r) => srcNo.set(r.id, r.no));
  }
  let sourceNo: string | undefined;
  if (doc.sourceDocId) {
    const [s] = await db.select({ no: schema.salesDocs.no }).from(schema.salesDocs).where(eq(schema.salesDocs.id, doc.sourceDocId));
    sourceNo = s?.no;
  }
  return {
    kind, id: doc.id, no: doc.no, status: doc.status, printed: doc.printed, postedBy: doc.postedByName, createdBy: doc.createdByName, time: doc.time,
    header: {
      date: doc.date, customerName: doc.customerName, salesRep: doc.salesRep, reference: doc.reference, orderNo: doc.orderNo, payTerm: doc.payTerm,
      pricing: doc.pricing, cuNo: doc.cuNo, method: doc.method, tendered: doc.tendered, expiry: doc.expiry, comments: doc.comments,
      reason: doc.reason, deliveredBy: doc.deliveredBy, sourceDocId: doc.sourceDocId,
    },
    customer: await customerInfo(user.orgId, doc.customerId),
    lines: lines.map((l) => {
      const it = items.get(l.itemId);
      return {
        key: l.id, itemId: l.itemId, code: l.code, name: l.name, packSize: l.packSize, pw: l.pw, qty: l.qty, bonus: l.bonus, price: l.price,
        discPct: l.discPct, vatPct: l.vatPct, requested: l.requested, rx: l.rx, sourceLineId: l.sourceLineId, batch: l.batch, expiry: l.expiry,
        minPrice: it?.minPrice ?? 0, stock: stock.get(l.itemId) ?? 0, cost: l.unitCost ?? (it ? Number(it.avgCost) || Number(it.lastCost) : 0),
        sourceNo: l.sourceLineId ? srcNo.get(l.sourceLineId) : undefined,
      };
    }),
    reps: await reps(user.orgId), canBelowMin: can(user, "perm-sell-below-min"), sourceNo,
  };
}

/** Editor props for a new document, optionally seeded from a quotation (?from=) or a previous document (?copy=). */
export async function newEditor(user: CurrentUser, kind: SalesKind, opts: { from?: string; copy?: string }): Promise<EditorProps> {
  const base: EditorProps = {
    kind, id: null, no: "New", status: "DRAFT", printed: 0, postedBy: null, createdBy: user.display, time: null,
    header: blankHeader(kind), customer: null, lines: [], reps: await reps(user.orgId), canBelowMin: can(user, "perm-sell-below-min"),
  };
  if (kind === "CASH_INV") {
    const [walk] = await db.select().from(schema.customers).where(and(eq(schema.customers.orgId, user.orgId), eq(schema.customers.name, "CASH CUSTOMER (NR)"), eq(schema.customers.customerType, "cash")));
    if (walk) base.customer = await customerInfo(user.orgId, walk.id);
  }
  const srcId = opts.from ?? opts.copy;
  if (!srcId) return base;
  const [src] = await db.select().from(schema.salesDocs).where(and(eq(schema.salesDocs.orgId, user.orgId), eq(schema.salesDocs.id, srcId)));
  if (!src) return base;
  const srcLines = await db.select().from(schema.salesDocLines).where(eq(schema.salesDocLines.docId, src.id)).orderBy(asc(schema.salesDocLines.lineNo));
  const { items, stock } = await itemMeta(user.orgId, srcLines.map((l) => l.itemId));
  const customer = await customerInfo(user.orgId, src.customerId);
  if (customer && MODULES[kind].customerType && customer.customerType !== MODULES[kind].customerType) {
    return { ...base, notice: `${src.no} belongs to a ${customer.customerType === "cash" ? "cash" : "credit"} customer, so it cannot be copied here.` };
  }

  // Merge posted batch pieces back into one line per item/price when copying a posted invoice.
  const merged: typeof srcLines = [];
  for (const l of srcLines) {
    const m = merged.find((x) => x.itemId === l.itemId && x.price === l.price && x.pw === l.pw && x.discPct === l.discPct && x.vatPct === l.vatPct);
    if (m && opts.copy) { m.qty = round4(m.qty + l.qty); m.bonus = round4(m.bonus + l.bonus); } else merged.push({ ...l });
  }

  const left = new Map(stock); // stock left after earlier lines, in pieces
  const lines: EditorLine[] = merged.map((l, i) => {
    const it = items.get(l.itemId);
    const per = pcsPer(l.pw, l.packSize);
    let qty = l.qty;
    let requested: number | null = null;
    if (opts.from && src.kind === "QUOTE") {
      const avail = Math.max(0, round4((left.get(l.itemId) ?? 0) / per));
      qty = Math.min(l.qty, avail);
      requested = l.qty;
      left.set(l.itemId, round4((left.get(l.itemId) ?? 0) - qty * per));
    }
    return {
      key: `n${i}`, itemId: l.itemId, code: l.code, name: l.name, packSize: l.packSize, pw: kind === "QUOTE" ? l.pw : l.pw,
      qty, bonus: l.bonus, price: l.price, discPct: l.discPct, vatPct: l.vatPct || (it ? vatRateFor(it.taxCode) : 0),
      requested, rx: l.rx, sourceLineId: null, batch: "", expiry: "", minPrice: it?.minPrice ?? 0, stock: stock.get(l.itemId) ?? 0,
      cost: it ? Number(it.avgCost) || Number(it.lastCost) : 0,
    };
  });
  const kept = lines.filter((l) => l.qty > 0);
  const dropped = lines.length - kept.length;
  const copied = opts.from ? `Copied from quotation ${src.no}. Review and save.` : `Copied from ${src.no}. Review and save.`;
  return {
    ...base, customer: customer ?? base.customer, lines: kept,
    header: {
      ...base.header, customerName: src.customerName, salesRep: src.salesRep, reference: src.reference, pricing: src.pricing,
      payTerm: customer?.payTerm ?? src.payTerm, orderNo: src.orderNo,
      sourceDocId: opts.from && src.kind === "QUOTE" ? src.id : opts.copy ? src.sourceDocId : null,
    },
    notice: dropped ? `${copied} ${dropped} line(s) have no stock available and were left out.` : copied,
  };
}
