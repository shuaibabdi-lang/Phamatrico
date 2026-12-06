"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";

const A = schema.expenseAccounts;
const KEY = "gl-exp-setup";
export type ExpenseAccountInput = { id?: string; name: string; code: string };

export async function saveExpenseAccount(input: ExpenseAccountInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    const name = input.name.trim().toUpperCase();
    if (!name) throw new AppError("Enter the expense account name.");
    const [dup] = await db.select({ id: A.id }).from(A)
      .where(and(eq(A.orgId, user.orgId), sql`lower(${A.name}) = lower(${name})`, input.id ? ne(A.id, input.id) : undefined));
    if (dup) throw new AppError(`An expense account named "${name}" already exists.`);
    if (input.id) {
      const r = await db.update(A).set({ name, code: input.code.trim() }).where(and(eq(A.orgId, user.orgId), eq(A.id, input.id))).returning({ id: A.id });
      if (!r.length) throw new AppError("Expense account not found.");
      return { message: `Expense account ${name} updated.` };
    }
    await db.insert(A).values({ orgId: user.orgId, name, code: input.code.trim() });
    return { message: `Expense account ${name} saved.` };
  });
}

export async function deleteExpenseAccount(id: string) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [a] = await db.select().from(A).where(and(eq(A.orgId, user.orgId), eq(A.id, id)));
    if (!a) throw new AppError("Expense account not found.");
    const [used] = await db.select({ id: schema.expenses.id }).from(schema.expenses).where(eq(schema.expenses.accountId, id)).limit(1);
    if (used) throw new AppError(`"${a.name}" has expenses recorded, so it cannot be deleted.`);
    await db.delete(A).where(eq(A.id, id));
    return { message: `Expense account ${a.name} deleted.` };
  });
}
