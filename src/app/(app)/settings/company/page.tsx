import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { PageHeader } from "@/components/ui";
import { CompanyForm } from "./form";

export const metadata: Metadata = { title: "Company Details" };

export default async function CompanyPage() {
  const me = await requirePage("co-details");
  const c = await getCompany(me.orgId);
  return (
    <>
      <PageHeader title="Company Details" subtitle="These details print on every cash and sales invoice and show in the top bar." />
      <CompanyForm initial={{
        name: c.name, kraPin: c.kraPin, email: c.email, phone: c.phone, pobox: c.pobox, address: c.address, web: c.web,
        closedTo: c.closedTo ?? "", logo: c.logo,
      }} />
    </>
  );
}
