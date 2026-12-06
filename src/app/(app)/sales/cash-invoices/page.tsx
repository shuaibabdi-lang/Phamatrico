import type { Metadata } from "next";
import { DocList, type ListSearch } from "../_doc/list";

export const metadata: Metadata = { title: "Cash Invoices" };

export default function Page({ searchParams }: { searchParams: Promise<ListSearch> }) {
  return <DocList kind="CASH_INV" searchParams={searchParams} />;
}
