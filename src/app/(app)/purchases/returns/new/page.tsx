import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { today } from "@/lib/format";
import { ReturnEditor } from "../editor";

export const metadata: Metadata = { title: "New Goods Returned" };

export default async function NewReturn() {
  await requirePage("p-goods-returned");
  return <ReturnEditor doc={{ date: today(), supplierId: "", supplierName: "", reason: "", cuNo: "" }} lines={[]} />;
}
