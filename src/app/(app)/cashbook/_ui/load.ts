import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { today } from "@/lib/format";
import type { CashKind } from "@/lib/cashbook-posting";
import type { Alloc, CashDoc } from "./cash-editor";

export async function cashbookOptions(orgId: string) {
  const A = schema.cashbookAccounts;
  return db.select({ id: A.id, name: A.name }).from(A).where(eq(A.orgId, orgId)).orderBy(asc(A.name));
}

export function blankCash(kind: CashKind): CashDoc {
  return {
    kind, date: today(), cashbookId: "", partyType: kind === "RECEIPT" ? "Customer" : "Supplier", partyId: "", accountCode: "", name: "",
    amount: "", method: kind === "RECEIPT" ? "Cash" : "Bank Transfer", chequeDate: "", accountNo: "", reference: "", description: "", note: "",
  };
}

export async function loadCash(orgId: string, kind: CashKind, id: string): Promise<{ doc: CashDoc; allocs: Alloc[] } | null> {
  const T = schema.cashTransactions, A = schema.allocations;
  const [t] = await db.select().from(T).where(and(eq(T.orgId, orgId), eq(T.id, id), eq(T.kind, kind)));
  if (!t) return null;
  const D = kind === "RECEIPT" ? schema.salesDocs : schema.purchaseDocs;
  const link = kind === "RECEIPT" ? A.salesDocId : A.purchaseDocId;
  const allocs = await db.select({ docId: D.id, no: D.no, date: D.date, amount: A.amount }).from(A).innerJoin(D, eq(D.id, link)).where(eq(A.cashTxId, id));
  return {
    doc: {
      id: t.id, no: t.no, status: t.status, createdByName: t.createdByName, postedByName: t.postedByName ?? "",
      kind, date: t.date, cashbookId: t.cashbookId ?? "", partyType: t.partyType, partyId: (kind === "RECEIPT" ? t.customerId : t.supplierId) ?? "",
      accountCode: t.accountCode, name: t.name, amount: String(t.amount), method: t.method, chequeDate: t.chequeDate ?? "", accountNo: t.accountNo,
      reference: t.reference, description: t.description, note: t.note,
    },
    allocs,
  };
}
