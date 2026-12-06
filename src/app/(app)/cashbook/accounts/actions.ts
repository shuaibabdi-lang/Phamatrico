"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { round2 } from "@/lib/format";

const A = schema.cashbookAccounts;
const KEY = "cb-acc-setup";
export type CashbookInput = { id?: string; name: string; accountNo: string; type: string; openingBalance: string };

export async function saveCashbookAccount(input: CashbookInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    const name = input.name.trim().toUpperCase();
    if (!name) throw new AppError("Enter the cashbook account name.");
    const type = (["CASH", "BANK", "MOBILE_MONEY"] as const).find((t) => t === input.type) ?? "BANK";
    const ob = String(input.openingBalance ?? "").replaceAll(",", "").trim();
    const openingBalance = ob ? round2(Number(ob)) : 0;
    if (!Number.isFinite(openingBalance)) throw new AppError("Enter a valid opening balance.");
    const [dup] = await db.select({ id: A.id }).from(A)
      .where(and(eq(A.orgId, user.orgId), sql`lower(${A.name}) = lower(${name})`, input.id ? ne(A.id, input.id) : undefined));
    if (dup) throw new AppError(`A cashbook account named "${name}" already exists.`);
    const values = { name, accountNo: input.accountNo.trim(), type, openingBalance };
    if (input.id) {
      const r = await db.update(A).set(values).where(and(eq(A.orgId, user.orgId), eq(A.id, input.id))).returning({ id: A.id });
      if (!r.length) throw new AppError("Cashbook account not found.");
      return { message: `Cashbook account ${name} updated.` };
    }
    await db.insert(A).values({ orgId: user.orgId, ...values });
    return { message: `Cashbook account ${name} saved.` };
  });
}

export async function deleteCashbookAccount(id: string) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [a] = await db.select().from(A).where(and(eq(A.orgId, user.orgId), eq(A.id, id)));
    if (!a) throw new AppError("Cashbook account not found.");
    const [used] = await db.execute<{ n: string }>(sql`
      select (select count(*) from cash_transactions where cashbook_id = ${id}) + (select count(*) from expenses where cashbook_id = ${id}) as n`);
    if (Number(used.n) > 0) throw new AppError(`"${a.name}" has receipts, payments or expenses recorded, so it cannot be deleted.`);
    await db.delete(A).where(eq(A.id, id));
    return { message: `Cashbook account ${a.name} deleted.` };
  });
}
