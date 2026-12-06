import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { cashbookLedger } from "@/lib/cashbook-posting";
import { AppError } from "@/lib/errors";
import { dmy, firstOfMonth, money, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ListControls } from "@/components/list-controls";
import { CsvButton } from "@/components/csv";
import { like, readParams, type SearchParams } from "@/app/(app)/purchases/_ui/params";

export const metadata: Metadata = { title: "Cashbook Ledger" };

const LINK = { RCP: "/cashbook/receipts", PAY: "/cashbook/payments", EXP: "/ledger/expenses" } as const;

export default async function CashbookLedgerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const user = await requirePage("cb-acc-setup");
  const { id } = await params;
  const p = await readParams(searchParams);
  const from = p("from", firstOfMonth()), to = p("to", today()), q = p("q");
  let led;
  try { led = await cashbookLedger(db, user.orgId, id, from, to); }
  catch (e) { if (e instanceof AppError) notFound(); throw e; }
  const lines = led.lines.filter((l) => like(q, l.no, l.party, l.reference, l.type));
  return (
    <>
      <PageHeader title={`Cashbook Ledger: ${led.account.name}`} subtitle={`${led.account.accountNo || "No account number"} · ${dmy(from)} to ${dmy(to)}`}
        actions={<>
          <CsvButton filename={`cashbook-${led.account.name}-${from}-${to}.csv`} header={["Date", "Doc No", "Type", "Party", "Reference", "Receipts", "Payments", "Balance"]}
            rows={[["", "B/F", "", "Balance Brought Forward", "", "", "", led.bf.toFixed(2)], ...lines.map((l) => [l.date, l.no, l.type, l.party, l.reference, l.inflow.toFixed(2), l.outflow.toFixed(2), l.balance.toFixed(2)])]} />
          <Link href="/cashbook/accounts" className="btn">Close</Link>
        </>} />
      <ListControls dates placeholder="Search doc no, party or reference" />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Date</th><th>Doc No</th><th>Type</th><th>Party</th><th>Reference</th><th className="num">Receipts</th><th className="num">Payments</th><th className="num">Balance</th></tr></thead>
          <tbody>
            <tr className="font-semibold"><td /><td>B/F</td><td /><td>Balance Brought Forward</td><td /><td /><td /><td className="num">{money(led.bf)}</td></tr>
            {lines.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-muted">No posted transactions in this period.</td></tr>}
            {lines.map((l, i) => (
              <tr key={i}><td>{dmy(l.date)}</td><td className="font-mono">{l.type === "EXP" ? l.no : <a className="link" href={`${LINK[l.type]}?q=${l.no}`}>{l.no}</a>}</td><td>{l.type}</td>
                <td>{l.party}</td><td>{l.reference}</td><td className="num">{l.inflow ? money(l.inflow) : ""}</td><td className="num">{l.outflow ? money(l.outflow) : ""}</td><td className="num">{money(l.balance)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr className="font-semibold"><td colSpan={5} className="px-3 py-2">Totals · closing balance</td><td className="num px-3">{money(led.totals.inflow)}</td>
            <td className="num px-3">{money(led.totals.outflow)}</td><td className="num px-3">{money(led.closing)}</td></tr></tfoot>
        </table>
      </div>
    </>
  );
}
