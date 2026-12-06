"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { COUNTIES, CUSTOMER_CATEGORIES, EMAIL_RE, PAY_TERMS } from "@/lib/format";
import { nextNo } from "@/lib/numbering";

const C = schema.customers;
const KEY = "s-cust-setup";

export type CustomerInput = {
  id?: string; name: string; email: string; phone: string; county: string; town: string; category: string;
  creditLimit: string; payTerm: string; pin: string; registered: boolean; customerType: "" | "cash" | "sales";
};

export async function saveCustomer(input: CustomerInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    const name = input.name.trim().toUpperCase();
    if (!name) throw new AppError("Enter the customer name.", "name");
    const email = input.email.trim();
    if (email && !EMAIL_RE.test(email)) throw new AppError("Enter a valid email address.", "email");
    const creditLimit = input.creditLimit.trim() === "" ? 0 : Number(input.creditLimit.replaceAll(",", ""));
    if (!(creditLimit >= 0)) throw new AppError("Credit limit must be 0 or more.", "creditLimit");
    if (input.customerType !== "cash" && input.customerType !== "sales") throw new AppError("Choose Cash invoice or Sales invoice for this customer.", "customerType");
    const values = {
      name, email, creditLimit, phone: input.phone.trim(), town: input.town.trim(),
      county: COUNTIES.includes(input.county) ? input.county : "",
      category: CUSTOMER_CATEGORIES.includes(input.category) ? input.category : "RETAIL CUSTOMERS",
      payTerm: PAY_TERMS.includes(input.payTerm) ? input.payTerm : "Cash on Delivery",
      pin: input.pin.trim().toUpperCase(), registered: !!input.registered, customerType: input.customerType,
    };
    if (input.id) {
      const r = await db.update(C).set(values).where(and(eq(C.orgId, user.orgId), eq(C.id, input.id))).returning({ id: C.id });
      if (!r.length) throw new AppError("This customer no longer exists.");
      return { message: "Customer updated." };
    }
    const code = await db.transaction(async (tx) => {
      const code = await nextNo(tx, user.orgId, "customer");
      await tx.insert(C).values({ orgId: user.orgId, code, ...values });
      return code;
    });
    return { message: `Customer added with ID ${code}.` };
  });
}

export async function setCustomersBlocked(ids: string[], blocked: boolean) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select the customers first.");
    const r = await db.update(C).set({ blocked }).where(and(eq(C.orgId, user.orgId), inArray(C.id, ids))).returning({ id: C.id });
    return { message: `${r.length} customer(s) ${blocked ? "blocked" : "unblocked"}.` };
  });
}

/** Any document, draft or posted, that names the customer. */
async function busyIds(orgId: string, ids: string[]) {
  const list = sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `);
  const rows = await db.execute<{ id: string }>(sql`
    select customer_id as id from sales_docs where org_id = ${orgId} and customer_id in (${list})
    union select customer_id from cash_transactions where org_id = ${orgId} and customer_id in (${list})
    union select customer_id from party_journals where org_id = ${orgId} and customer_id in (${list})`);
  return new Set(rows.map((r) => r.id));
}

export async function deleteCustomers(ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select the customers to delete first.");
    const rows = await db.select().from(C).where(and(eq(C.orgId, user.orgId), inArray(C.id, ids)));
    if (!rows.length) throw new AppError("Those customers no longer exist.");
    const busy = await busyIds(user.orgId, rows.map((r) => r.id));
    const codes = rows.filter((r) => busy.has(r.id)).map((r) => r.code);
    if (codes.length) throw new AppError(`${codes.join(", ")} ${codes.length === 1 ? "has" : "have"} transactions and cannot be deleted. Nothing was deleted.`);
    await db.delete(C).where(and(eq(C.orgId, user.orgId), inArray(C.id, rows.map((r) => r.id))));
    return { message: `${rows.length} customer(s) deleted.` };
  });
}
