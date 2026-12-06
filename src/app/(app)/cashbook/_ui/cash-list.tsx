import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { dmy, money, round2, today } from "@/lib/format";
import type { CashKind } from "@/lib/cashbook-posting";
import { ListControls } from "@/components/list-controls";
import { DocList } from "@/app/(app)/purchases/_ui/doc-list";
import { like, readParams, type SearchParams } from "@/app/(app)/purchases/_ui/params";
import { deletePayments, deleteReceipts } from "./actions";

export function chequeStatus(t: { method: string; status: string; chequeDate: string | null; date: string }) {
  if (t.method !== "Cheque") return "";
  if (t.status !== "POSTED") return "Unprocessed";
  return (t.chequeDate ?? t.date) > today() ? "Post-dated" : "Processed";
}

/** Receipts / payments list: opens on today, with a total line for the filtered rows. */
export async function CashList({ orgId, kind, searchParams }: { orgId: string; kind: CashKind; searchParams: SearchParams }) {
  const R = kind === "RECEIPT";
  const p = await readParams(searchParams);
  const sp = await searchParams;
  const q = p("q"), from = "from" in sp ? p("from") : today(), to = "to" in sp ? p("to") : today();
  const T = schema.cashTransactions;
  const cb = new Map((await db.select({ id: schema.cashbookAccounts.id, name: schema.cashbookAccounts.name }).from(schema.cashbookAccounts)
    .where(eq(schema.cashbookAccounts.orgId, orgId))).map((c) => [c.id, c.name]));
  const docs = (await db.select().from(T)
    .where(and(eq(T.orgId, orgId), eq(T.kind, kind), from ? gte(T.date, from) : undefined, to ? lte(T.date, to) : undefined))
    .orderBy(desc(T.date), desc(T.no)).limit(2000))
    .filter((t) => like(q, t.no, t.date, t.accountCode, t.name, t.method, t.reference, t.amount, t.createdByName, t.accountNo));
  const base = R ? "/cashbook/receipts" : "/cashbook/payments";
  const rows = docs.map((t) => ({
    id: t.id, href: `${base}/${t.id}`, status: t.status,
    cells: R
      ? [t.no, dmy(t.date), t.partyType === "Other" ? "O" : "C", t.accountCode, t.name, money(t.amount), cb.get(t.cashbookId ?? "") ?? "", t.method.toUpperCase(), t.reference, t.postedByName || t.createdByName, "MAIN"]
      : [t.no, dmy(t.date), t.partyType === "Other" ? "O" : "S", t.accountCode, t.name, money(t.amount), cb.get(t.cashbookId ?? "") ?? "", t.method.toUpperCase(), t.accountNo, t.reference, chequeStatus(t), t.postedByName || t.createdByName, "MAIN"],
  }));
  const cols = (R
    ? ["DocNo", "Date", "GCS", "A/C", "Name", "Amount", "CashBook", "Mode", "Ref", "UserName", "Branch"]
    : ["DocNo", "Date", "GCS", "A/C", "Name", "Amount", "CashBook", "Mode", "AccountNo", "Ref", "ChequeStatus", "UserName", "Branch"])
    .map((label) => ({ label, num: label === "Amount" }));
  const total = round2(docs.reduce((s, t) => s + t.amount, 0));
  return (
    <>
      <ListControls dates placeholder="Search number, account, name, mode, reference, amount" />
      <p className="mb-2 text-sm text-muted">
        Filter: {from || to ? <>date between <b>{from ? dmy(from) : "first"}</b> and <b>{to ? dmy(to) : "last"}</b></> : "all dates"} and Total - <b className="text-ink">{money(total)}</b>
      </p>
      <DocList noun={R ? "customer receipt(s)" : "supplier payment(s)"} newHref={`${base}/new`} deleteAction={R ? deleteReceipts : deletePayments}
        cols={cols} rows={rows} empty={R ? "No receipts match your search." : "No payments match your search."} />
    </>
  );
}
