import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { CashEditor } from "../../_ui/cash-editor";
import { blankCash, cashbookOptions } from "../../_ui/load";

export const metadata: Metadata = { title: "New Customer Receipt" };

export default async function NewPage() {
  const user = await requirePage("cb-customer-receipts");
  return <CashEditor doc={blankCash("RECEIPT")} allocs={[]} cashbooks={await cashbookOptions(user.orgId)} />;
}
