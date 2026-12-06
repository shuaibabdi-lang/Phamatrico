import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { CashEditor } from "../../_ui/cash-editor";
import { cashbookOptions, loadCash } from "../../_ui/load";

export const metadata: Metadata = { title: "Supplier Payment" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("cb-supplier-payments");
  const { id } = await params;
  const [d, cashbooks] = await Promise.all([loadCash(user.orgId, "PAYMENT", id), cashbookOptions(user.orgId)]);
  if (!d) notFound();
  return <CashEditor key={`${d.doc.id}-${d.doc.status}`} doc={d.doc} allocs={d.allocs} cashbooks={cashbooks} />;
}
