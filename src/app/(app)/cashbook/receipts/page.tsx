import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import type { SearchParams } from "@/app/(app)/purchases/_ui/params";
import { CashList } from "../_ui/cash-list";

export const metadata: Metadata = { title: "Customer Receipts" };

export default async function ListPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("cb-customer-receipts");
  return (
    <>
      <PageHeader title="Customer Receipts" subtitle="Money received from customers. Allocate it to open invoices, or leave it on account. The list opens on today." />
      <CashList orgId={user.orgId} kind="RECEIPT" searchParams={searchParams} />
    </>
  );
}
