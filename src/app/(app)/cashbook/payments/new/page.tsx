import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { CashEditor } from "../../_ui/cash-editor";
import { blankCash, cashbookOptions } from "../../_ui/load";

export const metadata: Metadata = { title: "New Supplier Payment" };

export default async function NewPage() {
  const user = await requirePage("cb-supplier-payments");
  return <CashEditor doc={blankCash("PAYMENT")} allocs={[]} cashbooks={await cashbookOptions(user.orgId)} />;
}
