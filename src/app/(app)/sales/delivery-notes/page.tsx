import type { Metadata } from "next";
import { DocList, type ListSearch } from "../_doc/list";

export const metadata: Metadata = { title: "Delivery Notes" };

export default function Page({ searchParams }: { searchParams: Promise<ListSearch> }) {
  return <DocList kind="DELIVERY_NOTE" searchParams={searchParams} />;
}
