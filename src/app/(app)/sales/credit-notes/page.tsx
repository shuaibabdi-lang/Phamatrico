import type { Metadata } from "next";
import { DocList, type ListSearch } from "../_doc/list";

export const metadata: Metadata = { title: "Credit Notes" };

export default function Page({ searchParams }: { searchParams: Promise<ListSearch> }) {
  return <DocList kind="CREDIT_NOTE" searchParams={searchParams} />;
}
