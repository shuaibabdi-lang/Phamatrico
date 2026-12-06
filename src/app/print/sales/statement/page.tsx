import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { statementFor } from "@/lib/balances";
import { getCompany } from "@/lib/company";
import { firstOfYear, nowStamp, today } from "@/lib/format";
import { StatementSheet } from "@/app/(app)/sales/statement/sheet";

export const metadata: Metadata = { title: "Customer Statement" };

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");

export default async function PrintStatement({ searchParams }: { searchParams: Promise<{ customer?: string; start?: string; end?: string }> }) {
  const user = await requirePage("s-statement");
  const sp = await searchParams;
  if (!sp.customer || !/^[0-9a-f-]{36}$/i.test(sp.customer)) notFound();
  const start = isDate(sp.start) ? sp.start! : firstOfYear();
  const end = isDate(sp.end) ? sp.end! : today();
  const st = await statementFor(db, "customer", user.orgId, sp.customer, start, end).catch(() => null);
  if (!st) notFound();
  const company = await getCompany(user.orgId);
  const registered = (st.party as { registered?: boolean }).registered;
  return (
    <div className="relative">
      {registered && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={company.logo || "/brand/phamatrico-logo.svg"} alt="" aria-hidden className="pointer-events-none absolute left-1/2 top-1/3 w-2/3 -translate-x-1/2 opacity-[0.07]" />
      )}
      <StatementSheet s={st} code={st.party.code} name={st.party.name} start={start} end={end} companyName={registered ? company.name : null} stamp={nowStamp()} />
    </div>
  );
}
