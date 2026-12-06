import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import type { SearchParams } from "@/app/(app)/purchases/_ui/params";
import { CashList } from "../_ui/cash-list";

export const metadata: Metadata = { title: "Supplier Payments" };

export default async function ListPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("cb-supplier-payments");
  return (
    <>
      <PageHeader title="Supplier Payments" subtitle="Money paid to suppliers, allocated to open supplier invoices. Cheques clear on the cheque date. The list opens on today." />
      <CashList orgId={user.orgId} kind="PAYMENT" searchParams={searchParams} />
    </>
  );
}
