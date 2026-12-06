import type { Metadata } from "next";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { statementFor } from "@/lib/balances";
import { getCompany } from "@/lib/company";
import { firstOfYear, nowStamp, today } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { StatementFilters } from "./filters";
import { StatementSheet } from "./sheet";

export const metadata: Metadata = { title: "Customer Statement" };

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");

export default async function StatementPage({ searchParams }: { searchParams: Promise<{ customer?: string; start?: string; end?: string }> }) {
  const user = await requirePage("s-statement");
  const sp = await searchParams;
  const start = isDate(sp.start) ? sp.start! : firstOfYear();
  const end = isDate(sp.end) ? sp.end! : today();
  let st: Awaited<ReturnType<typeof statementFor>> | null = null;
  let error = "";
  if (sp.customer && /^[0-9a-f-]{36}$/i.test(sp.customer)) {
    if (start > end) error = "The start date is after the end date.";
    else st = await statementFor(db, "customer", user.orgId, sp.customer, start, end).catch(() => null);
    if (!st && !error) error = "Customer not found. Type the customer name and choose it from the list.";
  }
  const company = await getCompany(user.orgId);
  return (
    <>
      <PageHeader title="Customer Statement" subtitle="Posted invoices, cash tendered, receipts, credit notes and journals with a running balance, total due and ageing." />
      <StatementFilters key={sp.customer ?? "none"} customer={st ? { id: st.party.id, name: st.party.name } : null} start={start} end={end}
        printHref={st ? `/print/sales/statement?customer=${st.party.id}&start=${start}&end=${end}` : null} />
      {error && <div className="msg-error mb-3">{error}</div>}
      {st ? (
        <div className="card p-5">
          <StatementSheet s={st} code={st.party.code} name={st.party.name} start={start} end={end}
            companyName={(st.party as { registered?: boolean }).registered ? company.name : null} stamp={nowStamp()} />
        </div>
      ) : !error && <div className="card p-10 text-center text-muted">Choose a customer and press Apply to see the statement.</div>}
    </>
  );
}
