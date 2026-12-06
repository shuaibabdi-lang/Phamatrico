"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { CURRENCIES, EMAIL_RE, SUPPLIER_CATEGORIES } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { supplierHasActivity } from "@/lib/purchases-posting";

const S = schema.suppliers;
const KEY = "p-supplier-setup";

export type SupplierInput = {
  id?: string; name: string; category: string; email: string; phone: string; country: string; town: string;
  currency: string; creditLimit: string; pin: string;
};

export async function saveSupplier(input: SupplierInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    const name = input.name.trim().toUpperCase();
    if (!name) throw new AppError("Enter the supplier name.");
    const credit = input.creditLimit.trim() === "" ? 0 : Number(input.creditLimit.replaceAll(",", ""));
    if (!(credit >= 0)) throw new AppError("Credit limit must be 0 or more.");
    const email = input.email.trim();
    if (email && !EMAIL_RE.test(email)) throw new AppError("Enter a valid email address.");
    const values = {
      name, email, credit, phone: input.phone.trim(), country: input.country.trim(), town: input.town.trim().toUpperCase(),
      category: SUPPLIER_CATEGORIES.includes(input.category) ? input.category : "Trade Creditors",
      currency: CURRENCIES.includes(input.currency) ? input.currency : "Kshs",
      pin: input.pin.trim().toUpperCase(),
    };
    const { credit: creditLimit, ...rest } = values;
    if (input.id) {
      const r = await db.update(S).set({ ...rest, creditLimit }).where(and(eq(S.orgId, user.orgId), eq(S.id, input.id))).returning({ id: S.id });
      if (!r.length) throw new AppError("This supplier no longer exists.");
      return { message: "Supplier updated." };
    }
    const code = await db.transaction(async (tx) => {
      const code = await nextNo(tx, user.orgId, "supplier");
      await tx.insert(S).values({ orgId: user.orgId, code, ...rest, creditLimit });
      return code;
    });
    return { message: `Supplier added with ID ${code}.` };
  });
}

export async function setSuppliersBlocked(ids: string[], blocked: boolean) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select the suppliers first.");
    await db.update(S).set({ blocked }).where(and(eq(S.orgId, user.orgId), inArray(S.id, ids)));
    return { message: `${ids.length} supplier(s) ${blocked ? "blocked" : "unblocked"}.` };
  });
}

export async function deleteSuppliers(ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select the suppliers to delete first.");
    const rows = await db.select().from(S).where(and(eq(S.orgId, user.orgId), inArray(S.id, ids)));
    const busy: string[] = [];
    for (const r of rows) if (await supplierHasActivity(db, user.orgId, r.id)) busy.push(r.code);
    if (busy.length) {
      throw new AppError(`${busy.join(", ")} ${busy.length === 1 ? "has" : "have"} transactions and cannot be deleted. Nothing was deleted.`);
    }
    await db.delete(S).where(and(eq(S.orgId, user.orgId), inArray(S.id, ids)));
    return { message: `${rows.length} supplier(s) deleted.` };
  });
}
