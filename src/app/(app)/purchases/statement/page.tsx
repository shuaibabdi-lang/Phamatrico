import type { Metadata } from "next";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { statementFor } from "@/lib/balances";
import { AppError } from "@/lib/errors";
import { firstOfYear, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { readParams, type SearchParams } from "../_ui/params";
import { StatementControls } from "./controls";
import { StatementSheet } from "./sheet";

export const metadata: Metadata = { title: "Supplier Statements" };

const ymd = (iso: string) => iso.replaceAll("-", "/");

export default async function SupplierStatementPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("p-supplier-statements");
  const p = await readParams(searchParams);
  const supplierId = p("supplier"), start = p("start", firstOfYear()), end = p("end", today());
  let st: Awaited<ReturnType<typeof statementFor>> | null = null;
  let error = "";
  if (supplierId) {
    if (start > end) error = "The start date is after the end date.";
    else {
      try { st = await statementFor(db, "supplier", user.orgId, supplierId, start, end); }
      catch (e) { if (e instanceof AppError) error = "Supplier not found. Type the supplier name and choose it from the list."; else throw e; }
    }
  }
  return (
    <>
      <PageHeader title="Supplier Statements" subtitle="Normal statement: posted invoices, payments, goods returned and journals with a running balance." />
      <StatementControls key={`${supplierId}|${start}|${end}`} supplierId={st ? supplierId : ""} supplierName={st?.party.name ?? ""} start={start} end={end} hasSheet={!!st} />
      {error && <p className="msg-error mb-3" role="alert">{error}</p>}
      {st && (
        <div className="card overflow-x-auto">
          <div className="border-b border-line px-4 py-3 text-sm">
            <div className="h2">SUPPLIER STATEMENTS</div>
            <div>Account No: <b className="font-mono">{st.party.code}</b> · NAME: <b>{st.party.name}</b></div>
            <div className="text-muted">Period : {ymd(start)} to {ymd(end)}</div>
          </div>
          <StatementSheet s={st} />
        </div>
      )}
      {!st && !error && <p className="text-sm text-muted">Choose a supplier and the dates, then press Apply.</p>}
    </>
  );
}
