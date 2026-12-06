import type { Metadata } from "next";
import { DocList, type ListSearch } from "../_doc/list";

export const metadata: Metadata = { title: "Quotations" };

export default function Page({ searchParams }: { searchParams: Promise<ListSearch> }) {
  return <DocList kind="QUOTE" searchParams={searchParams} />;
}
