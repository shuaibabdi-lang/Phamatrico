/* Pure sales rules shared by the server actions, pages and tests. No server-only imports. */
import type { SalesKind } from "@/db/schema";
import { pcsPer, round2, round4 } from "./format";

export type ModuleConf = {
  kind: SalesKind; perm: string; route: string; title: string; single: string; listTitle: string;
  customerType?: "cash" | "sales"; stock: "OUT" | "IN" | null; docType?: string;
};

export const MODULES: Record<SalesKind, ModuleConf> = {
  QUOTE: { kind: "QUOTE", perm: "s-quotes", route: "/sales/quotations", title: "Quotation", single: "quotation", listTitle: "Quotations", stock: null },
  CASH_INV: { kind: "CASH_INV", perm: "s-cash-inv", route: "/sales/cash-invoices", title: "Cash Invoice", single: "cash invoice", listTitle: "Cash Invoices", customerType: "cash", stock: "OUT", docType: "CASH_INV" },
  SALES_INV: { kind: "SALES_INV", perm: "s-invoice", route: "/sales/invoices", title: "Sales Invoice", single: "sales invoice", listTitle: "Sales Invoices", customerType: "sales", stock: "OUT", docType: "SALES_INV" },
  CREDIT_NOTE: { kind: "CREDIT_NOTE", perm: "s-credit", route: "/sales/credit-notes", title: "Credit Note", single: "credit note", listTitle: "Credit Notes", stock: "IN", docType: "CREDIT_NOTE" },
  DELIVERY_NOTE: { kind: "DELIVERY_NOTE", perm: "s-dnote", route: "/sales/delivery-notes", title: "Delivery Note", single: "delivery note", listTitle: "Delivery Notes", stock: null },
};

export type DraftLine = {
  itemId: string; code?: string; name?: string; packSize?: number;
  pw: "W" | "P"; qty: number; bonus: number; price: number; discPct: number; vatPct: number;
  requested?: number | null; rx?: string; sourceLineId?: string | null; batch?: string; expiry?: string;
};

export type DocPayload = {
  date: string; customerId: string | null; customerName: string; salesRep: string; reference: string; orderNo: string;
  payTerm: string; pricing: "WHOLESALE" | "RETAIL"; cuNo: string; method: string; tendered: number | null;
  expiry: string | null; comments: string; reason: string; deliveredBy: string; sourceDocId: string | null;
  lines: DraftLine[];
};

/** Minimum price is per pack; a piece line is compared with minPrice / packSize. Prices compared in cents, net of line discount. */
export function isBelowMin(line: { price: number; discPct: number; pw: string }, item: { minPrice: number; packSize: number }) {
  const min = Number(item.minPrice);
  if (!(min > 0)) return false;
  const pack = Number(item.packSize) > 0 ? Number(item.packSize) : 1;
  const unitMin = line.pw === "P" ? min / pack : min;
  const net = line.price * (1 - line.discPct / 100);
  return Math.round(net * 100) < Math.round(unitMin * 100);
}

/**
 * Split a posted line across its FIFO batch parts (pieces). Paid quantity is handed out first, bonus after.
 * The last part carries any quantity still pending against the quotation (requested - qty).
 */
export function splitLine(
  line: { qty: number; bonus: number; pw: string; requested?: number | null },
  pack: number,
  parts: { batch: string; expiry: string; qty: number }[],
) {
  const per = pcsPer(line.pw, pack);
  let paidLeft = line.qty;
  const out = parts.map((p) => {
    const units = round4(p.qty / per);
    const q = Math.min(units, paidLeft);
    paidLeft = round4(paidLeft - q);
    return { batch: p.batch, expiry: p.expiry, pieces: p.qty, qty: round4(q), bonus: round4(units - q), requested: round4(q) as number | null };
  });
  const pending = line.requested != null ? Math.max(0, round4(line.requested - line.qty)) : 0;
  if (out.length && line.requested != null) out[out.length - 1].requested = round4((out[out.length - 1].requested ?? 0) + pending);
  if (!line.requested) out.forEach((o) => (o.requested = null));
  return out;
}

export function lineTotal(l: { price: number; qty: number; discPct: number; vatPct: number }) {
  const base = l.price * l.qty;
  const net = base - (base * l.discPct) / 100;
  return net + (net * l.vatPct) / 100;
}
export const docAmount = (lines: { price: number; qty: number; discPct: number; vatPct: number }[]) =>
  round2(lines.reduce((s, l) => s + lineTotal(l), 0));
