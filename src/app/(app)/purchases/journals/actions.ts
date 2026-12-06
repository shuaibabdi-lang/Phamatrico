"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { round2 } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { assertPeriodOpen } from "@/lib/company";

const J = schema.partyJournals;
const KEY = "p-supplier-journals";

export type SupplierJournalInput = { id?: string; date: string; supplierId: string; type: "DEBIT" | "CREDIT"; amount: string; reference: string; reason: string };

export async function saveSupplierJournal(input: SupplierJournalInput) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!input.date) throw new AppError("Choose the journal date.");
    if (!input.supplierId) throw new AppError("Type the supplier name and choose it from the list.");
    const amount = round2(Number(String(input.amount).replaceAll(",", "")));
    if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
    if (!input.reason.trim()) throw new AppError("Enter the reason for the adjustment.");
    const type = input.type === "DEBIT" ? "DEBIT" : "CREDIT";
    return db.transaction(async (tx) => {
      await assertPeriodOpen(tx, user.orgId, input.date);
      const [s] = await tx.select().from(schema.suppliers).where(and(eq(schema.suppliers.orgId, user.orgId), eq(schema.suppliers.id, input.supplierId)));
      if (!s) throw new AppError("Supplier not found.");
      const values = { date: input.date, supplierId: s.id, partyName: s.name, type, amount, reference: input.reference.trim(), reason: input.reason.trim() } as const;
      if (input.id) {
        const [cur] = await tx.select().from(J).where(and(eq(J.orgId, user.orgId), eq(J.id, input.id))).for("update");
        if (!cur) throw new AppError("Journal not found.");
        if (cur.status === "POSTED") throw new AppError("Posted journals are locked.");
        await tx.update(J).set(values).where(eq(J.id, cur.id));
        return { message: `Journal ${cur.no} updated.` };
      }
      const no = await nextNo(tx, user.orgId, "SUPPLIER");
      await tx.insert(J).values({ orgId: user.orgId, kind: "SUPPLIER", no, ...values, createdByName: user.display });
      return { message: `Journal ${no} saved. It is not posted yet.` };
    });
  });
}

export async function postSupplierJournal(id: string, v: Verification) {
  return run(async () => {
    const user = await requireAction(KEY);
    const [j] = await db.select().from(J).where(and(eq(J.orgId, user.orgId), eq(J.id, id), eq(J.kind, "SUPPLIER")));
    if (!j) throw new AppError("Journal not found.");
    const by = await verifyPoster(user, v, `post supplier journal ${j.no}`);
    await db.transaction(async (tx) => {
      const [cur] = await tx.select().from(J).where(eq(J.id, id)).for("update");
      if (cur.status === "POSTED") throw new AppError("This journal is already posted.");
      await assertPeriodOpen(tx, user.orgId, cur.date);
      await tx.update(J).set({ status: "POSTED", postedByName: by, postedAt: new Date() }).where(eq(J.id, id));
    });
    return { message: `Journal ${j.no} posted.` };
  });
}

export async function deleteSupplierJournals(ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY);
    if (!ids.length) throw new AppError("Select a journal to delete first.");
    const rows = await db.select().from(J).where(and(eq(J.orgId, user.orgId), eq(J.kind, "SUPPLIER"), inArray(J.id, ids)));
    if (rows.some((r) => r.status === "POSTED")) throw new AppError("Posted journals cannot be deleted.");
    await db.delete(J).where(and(eq(J.orgId, user.orgId), inArray(J.id, rows.map((r) => r.id))));
    return { message: `${rows.length} deleted.` };
  });
}
