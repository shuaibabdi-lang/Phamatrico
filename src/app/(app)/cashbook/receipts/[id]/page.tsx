import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { CashEditor } from "../../_ui/cash-editor";
import { cashbookOptions, loadCash } from "../../_ui/load";

export const metadata: Metadata = { title: "Customer Receipt" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("cb-customer-receipts");
  const { id } = await params;
  const [d, cashbooks] = await Promise.all([loadCash(user.orgId, "RECEIPT", id), cashbookOptions(user.orgId)]);
  if (!d) notFound();
  return <CashEditor key={`${d.doc.id}-${d.doc.status}`} doc={d.doc} allocs={d.allocs} cashbooks={cashbooks} />;
}
