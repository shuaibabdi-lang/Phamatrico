"use server";

import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { round2 } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { assertPeriodOpen } from "@/lib/company";

const E = schema.expenses;
const KEY = "gl-expenses";
const MODES = ["Cash", "Bank Transfer", "M-Pesa", "Cheque"];
export type ExpenseInput = { id?: string; date: string; accountId: string; payee: string; amount: string; cashbookId: string; mode: string; reference: string; description: string };

export async function saveExpense(input: ExpenseInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!input.date) throw new AppError("Choose the expense date.");
    if (!input.accountId) throw new AppError("Choose an expense account. Set one up in Expense Account Setup first.");
    const amount = round2(Number(String(input.amount).replaceAll(",", "")));
    if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
    return db.transaction(async (tx) => {
      await assertPeriodOpen(tx, user.orgId, input.date);
      const [acc] = await tx.select().from(schema.expenseAccounts).where(and(eq(schema.expenseAccounts.orgId, user.orgId), eq(schema.expenseAccounts.id, input.accountId)));
      if (!acc) throw new AppError("Choose an expense account. Set one up in Expense Account Setup first.");
      if (input.cashbookId) {
        const [cb] = await tx.select({ id: schema.cashbookAccounts.id }).from(schema.cashbookAccounts)
          .where(and(eq(schema.cashbookAccounts.orgId, user.orgId), eq(schema.cashbookAccounts.id, input.cashbookId)));
        if (!cb) throw new AppError("Choose the paid-from account again; the one selected no longer exists.");
      }
      const values = {
        date: input.date, accountId: acc.id, payee: input.payee.trim(), amount, cashbookId: input.cashbookId || null,
        mode: MODES.includes(input.mode) ? input.mode : "Cash", reference: input.reference.trim(), description: input.description.trim(),
      };
      if (input.id) {
        const [cur] = await tx.select().from(E).where(and(eq(E.orgId, user.orgId), eq(E.id, input.id))).for("update");
        if (!cur) throw new AppError("Expense not found.");
        if (cur.status === "POSTED") throw new AppError("Posted expenses cannot be changed.");
        await tx.update(E).set(values).where(eq(E.id, cur.id));
        return { message: `Expense ${cur.no} updated.` };
      }
      const no = await nextNo(tx, user.orgId, "expense");
      await tx.insert(E).values({ orgId: user.orgId, no, ...values, createdByName: user.display });
      return { message: `Expense ${no} recorded. It is not posted yet.` };
    });
  });
}

export async function postExpense(id: string, v: Verification) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [e] = await db.select().from(E).where(and(eq(E.orgId, user.orgId), eq(E.id, id)));
    if (!e) throw new AppError("Expense not found.");
    const by = await verifyPoster(user, v, `post expense ${e.no}`);
    await db.transaction(async (tx) => {
      const [cur] = await tx.select().from(E).where(eq(E.id, id)).for("update");
      if (cur.status === "POSTED") throw new AppError("This expense is already posted.");
      await assertPeriodOpen(tx, user.orgId, cur.date);
      await tx.update(E).set({ status: "POSTED", postedByName: by, postedAt: new Date() }).where(eq(E.id, id));
    });
    return { message: `Expense ${e.no} posted.` };
  });
}

export async function deleteExpense(id: string) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [e] = await db.select().from(E).where(and(eq(E.orgId, user.orgId), eq(E.id, id)));
    if (!e) throw new AppError("Expense not found.");
    if (e.status === "POSTED") throw new AppError("Posted expenses cannot be deleted.");
    await db.delete(E).where(eq(E.id, id));
    return { message: `Expense ${e.no} deleted.` };
  });
}
