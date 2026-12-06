"use server";

import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction, verifyPoster, type Verification } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { round2 } from "@/lib/format";
import { nextNo } from "@/lib/numbering";
import { assertPeriodOpen } from "@/lib/company";
import { openInvoicesFor, postCashTx, validateAllocations, type AllocInput, type CashKind } from "@/lib/cashbook-posting";

const T = schema.cashTransactions;
const A = schema.allocations;
const KEY: Record<CashKind, string> = { RECEIPT: "cb-customer-receipts", PAYMENT: "cb-supplier-payments" };
const METHODS = ["Cash", "Bank Transfer", "Cheque", "M-Pesa", "Other"];

export async function loadOpenInvoices(kind: CashKind, partyId: string) {
  const user = await requireAction(KEY[kind]);
  return openInvoicesFor(db, kind, user.orgId, partyId);
}

export type CashInput = {
  id?: string; kind: CashKind; date: string; cashbookId: string; partyType: "Customer" | "Supplier" | "Other"; partyId: string; accountCode: string;
  name: string; amount: string; method: string; chequeDate: string; accountNo: string; reference: string; description: string; note: string;
  allocations: AllocInput[];
};

export async function saveCashTx(input: CashInput) {
  return run<{ id: string; no: string }>(async () => {
    const kind = input.kind === "PAYMENT" ? "PAYMENT" : "RECEIPT";
    const R = kind === "RECEIPT";
    const user = await requireAction(KEY[kind]);
    const cheque = input.method === "Cheque";
    if (cheque && !input.chequeDate) throw new AppError("Enter the cheque date.");
    const date = cheque ? input.chequeDate : input.date;
    if (!date) throw new AppError(R ? "Choose the receipt date." : "Choose the payment date.");
    const other = input.partyType === "Other";
    if (!other && !input.partyId) throw new AppError(R ? "Type the customer name and choose it from the list." : "Type the supplier name and choose it from the list.");
    if (other && !input.accountCode.trim()) throw new AppError("Enter the account ID.");
    const name = input.name.trim().toUpperCase();
    if (!name) throw new AppError(R ? "Enter the customer name." : "Enter the supplier name.");
    if (!input.reference.trim()) throw new AppError(R ? "Enter the receipt reference." : "Enter the payment reference.");
    const amount = round2(Number(String(input.amount).replaceAll(",", "")));
    if (!(amount > 0)) throw new AppError(R ? "Enter the amount received." : "Enter the amount paid.");
    const allocs = other ? [] : input.allocations.map((a) => ({ docId: a.docId, amount: round2(Number(a.amount)) }));

    return db.transaction(async (tx) => {
      await assertPeriodOpen(tx, user.orgId, date);
      let partyCode = input.accountCode.trim().toUpperCase();
      if (!other) {
        const pt = R ? schema.customers : schema.suppliers;
        const [party] = await tx.select().from(pt).where(and(eq(pt.orgId, user.orgId), eq(pt.id, input.partyId)));
        if (!party) throw new AppError(R ? "Type the customer name and choose it from the list." : "Type the supplier name and choose it from the list.");
        partyCode = party.code;
        await validateAllocations(tx, kind, user.orgId, party.id, allocs, amount);
      }
      if (input.cashbookId) {
        const [cb] = await tx.select({ id: schema.cashbookAccounts.id }).from(schema.cashbookAccounts)
          .where(and(eq(schema.cashbookAccounts.orgId, user.orgId), eq(schema.cashbookAccounts.id, input.cashbookId)));
        if (!cb) throw new AppError("Choose the cashbook account again; the one selected no longer exists.");
      }
      const values = {
        date, cashbookId: input.cashbookId || null, partyType: other ? "Other" as const : R ? "Customer" as const : "Supplier" as const,
        customerId: !other && R ? input.partyId : null, supplierId: !other && !R ? input.partyId : null,
        accountCode: partyCode, name, amount, method: METHODS.includes(input.method) ? input.method : "Cash",
        chequeDate: cheque ? input.chequeDate : null, accountNo: R ? "" : input.accountNo.trim(),
        reference: input.reference.trim(), description: input.description.trim(), note: input.note.trim(),
      };
      let id = input.id, no: string;
      if (id) {
        const [cur] = await tx.select().from(T).where(and(eq(T.orgId, user.orgId), eq(T.id, id), eq(T.kind, kind))).for("update");
        if (!cur) throw new AppError(R ? "Receipt not found." : "Payment not found.");
        if (cur.status === "POSTED") throw new AppError(R ? "This receipt is already posted." : "This payment is already posted.");
        await tx.update(T).set(values).where(eq(T.id, id));
        await tx.delete(A).where(eq(A.cashTxId, id));
        no = cur.no;
      } else {
        no = await nextNo(tx, user.orgId, kind);
        const [d] = await tx.insert(T).values({ orgId: user.orgId, kind, no, ...values, createdByName: user.display }).returning({ id: T.id });
        id = d.id;
      }
      if (allocs.length) {
        await tx.insert(A).values(allocs.map((a) => ({
          orgId: user.orgId, cashTxId: id!, amount: a.amount, salesDocId: R ? a.docId : null, purchaseDocId: R ? null : a.docId,
        })));
      }
      return { message: `${R ? "Receipt" : "Payment"} ${no} saved. It is not posted yet.`, data: { id: id!, no } };
    });
  });
}

export async function postCash(kind: CashKind, id: string, v: Verification) {
  return run(async () => {
    const user = await requireAction(KEY[kind]);
    const [d] = await db.select({ no: T.no }).from(T).where(and(eq(T.orgId, user.orgId), eq(T.id, id), eq(T.kind, kind)));
    if (!d) throw new AppError("Document not found.");
    const R = kind === "RECEIPT";
    const by = await verifyPoster(user, v, `${R ? "post customer receipt" : "post supplier payment"} ${d.no}`);
    await db.transaction((tx) => postCashTx(tx, user.orgId, id, by));
    return { message: `${R ? "Receipt" : "Payment"} ${d.no} posted.` };
  });
}

async function deleteCash(kind: CashKind, ids: string[]) {
  return run(async () => {
    const user = await requireAction(KEY[kind]);
    const R = kind === "RECEIPT";
    if (!ids.length) throw new AppError(R ? "Select the customer receipts to delete first." : "Select the supplier payments to delete first.");
    const rows = await db.select().from(T).where(and(eq(T.orgId, user.orgId), eq(T.kind, kind), inArray(T.id, ids)));
    if (rows.some((r) => r.status === "POSTED")) throw new AppError(R ? "Posted customer receipts cannot be deleted." : "Posted supplier payments cannot be deleted.");
    await db.delete(T).where(and(eq(T.orgId, user.orgId), inArray(T.id, rows.map((r) => r.id))));
    if (rows.length === 1) return { message: R ? "Customer receipt deleted." : "Supplier payment deleted." };
    return { message: `${rows.length} ${R ? "receipt(s)" : "payment(s)"} deleted.` };
  });
}

export async function deleteReceipts(ids: string[]) { return deleteCash("RECEIPT", ids); }
export async function deletePayments(ids: string[]) { return deleteCash("PAYMENT", ids); }
