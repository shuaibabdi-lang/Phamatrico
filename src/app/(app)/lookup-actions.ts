"use server";

import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/lib/auth";
import { batchBalances, onHandMap } from "@/lib/stock";
import { balanceOf } from "@/lib/balances";

export type ItemHit = {
  id: string; code: string; name: string; packSize: number; stock: number; subgroup: string; taxCode: string;
  retailPrice: number; tradePrice: number; wholesalePrice: number; minPrice: number; maxPrice: number;
  avgCost: number; lastCost: number;
};

/** Item search for pickers: code, name or barcode; blocked items excluded. */
export async function searchItems(q: string, limit = 12): Promise<ItemHit[]> {
  const user = await requireAction();
  const t = `%${q.trim()}%`;
  const rows = await db.select().from(schema.items)
    .where(and(eq(schema.items.orgId, user.orgId), eq(schema.items.blocked, false),
      q.trim() ? or(ilike(schema.items.code, t), ilike(schema.items.description, t), ilike(schema.items.barcode, t)) : undefined))
    .orderBy(asc(schema.items.description)).limit(limit);
  const stock = await onHandMap(db, user.orgId, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id, code: r.code, name: r.description, packSize: Number(r.packSize) || 1, stock: stock.get(r.id) ?? 0,
    subgroup: r.subgroup, taxCode: r.taxCode, retailPrice: r.retailPrice, tradePrice: r.tradePrice,
    wholesalePrice: r.wholesalePrice, minPrice: r.minPrice, maxPrice: r.maxPrice, avgCost: r.avgCost, lastCost: r.lastCost,
  }));
}

export async function itemBatches(itemId: string) {
  const user = await requireAction();
  return batchBalances(db, user.orgId, itemId);
}

export type PartyHit = {
  id: string; code: string; name: string; pin: string; creditLimit: number; balance: number;
  payTerm?: string; customerType?: string; registered?: boolean; blocked: boolean;
};

export async function searchCustomers(q: string, opts: { type?: "cash" | "sales"; includeBlocked?: boolean } = {}): Promise<PartyHit[]> {
  const user = await requireAction();
  const c = schema.customers;
  const t = `%${q.trim()}%`;
  const rows = await db.select().from(c).where(and(
    eq(c.orgId, user.orgId),
    opts.includeBlocked ? undefined : eq(c.blocked, false),
    opts.type ? eq(c.customerType, opts.type) : undefined,
    q.trim() ? or(ilike(c.name, t), ilike(c.code, t)) : undefined,
  )).orderBy(asc(c.name)).limit(12);
  return Promise.all(rows.map(async (r) => ({
    id: r.id, code: r.code, name: r.name, pin: r.pin, creditLimit: r.creditLimit, payTerm: r.payTerm,
    customerType: r.customerType, registered: r.registered, blocked: r.blocked,
    balance: await balanceOf(db, "customer", user.orgId, r.id),
  })));
}

export async function searchSuppliers(q: string, opts: { includeBlocked?: boolean } = {}): Promise<PartyHit[]> {
  const user = await requireAction();
  const s = schema.suppliers;
  const t = `%${q.trim()}%`;
  const rows = await db.select().from(s).where(and(
    eq(s.orgId, user.orgId),
    opts.includeBlocked ? undefined : eq(s.blocked, false),
    q.trim() ? or(ilike(s.name, t), ilike(s.code, t)) : undefined,
  )).orderBy(asc(s.name)).limit(12);
  return Promise.all(rows.map(async (r) => ({
    id: r.id, code: r.code, name: r.name, pin: r.pin, creditLimit: r.creditLimit, blocked: r.blocked,
    balance: await balanceOf(db, "supplier", user.orgId, r.id),
  })));
}

export async function salesRepNames() {
  const user = await requireAction();
  const rows = await db.select({ name: schema.salesReps.name }).from(schema.salesReps)
    .where(eq(schema.salesReps.orgId, user.orgId)).orderBy(sql`lower(${schema.salesReps.name})`);
  return rows.map((r) => r.name);
}
