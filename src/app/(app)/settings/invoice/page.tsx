import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { PageHeader } from "@/components/ui";
import { InvoiceForm } from "./form";

export const metadata: Metadata = { title: "Invoice Appearance" };

export default async function InvoicePage() {
  const me = await requirePage("co-invoice");
  const c = await getCompany(me.orgId);
  return (
    <>
      <PageHeader
        title="Invoice Appearance"
        subtitle="Choose what appears on the printed cash and sales invoices. In a terms line, {payment} is replaced by that invoice's payment term."
      />
      <InvoiceForm inv={c.invoice} pay={c.payment} />
    </>
  );
}
