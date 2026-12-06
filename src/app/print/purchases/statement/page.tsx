import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { statementFor } from "@/lib/balances";
import { getCompany } from "@/lib/company";
import { AppError } from "@/lib/errors";
import { firstOfYear, nowStamp, today } from "@/lib/format";
import { StatementSheet } from "@/app/(app)/purchases/statement/sheet";
import { Letterhead } from "../_letterhead";

export const metadata: Metadata = { title: "Supplier Statement" };

const ymd = (iso: string) => iso.replaceAll("-", "/");

export default async function PrintSupplierStatement({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("p-supplier-statements");
  const sp = await searchParams;
  const start = sp.start || firstOfYear(), end = sp.end || today();
  if (!sp.supplier || start > end) notFound();
  let st;
  try { st = await statementFor(db, "supplier", user.orgId, sp.supplier, start, end); }
  catch (e) { if (e instanceof AppError) notFound(); throw e; }
  const c = await getCompany(user.orgId);
  return (
    <div>
      <Letterhead c={c} />
      <h1 className="mb-2 text-center text-base font-bold tracking-widest">SUPPLIER STATEMENTS</h1>
      <div className="mb-3 border border-black p-2">
        <div><b>Account No:</b> {st.party.code}</div><div><b>NAME:</b> {st.party.name}</div>
        <div><b>Period :</b> {ymd(start)} to {ymd(end)}</div>
      </div>
      <StatementSheet s={st} print />
      <div className="mt-4 text-right text-[10px]">Printed {nowStamp()}</div>
    </div>
  );
}
