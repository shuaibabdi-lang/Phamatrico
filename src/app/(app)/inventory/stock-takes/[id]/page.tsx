import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { can, requirePage } from "@/lib/auth";
import { dmy } from "@/lib/format";
import { PageHeader, StatusBadge } from "@/components/ui";
import { loadTake } from "../../_ui/take-data";
import { VarianceReport } from "./variance";

export const metadata: Metadata = { title: "Stock Take" };

export default async function StockTakePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("st-mgr");
  const data = await loadTake(user.orgId, (await params).id);
  if (!data) notFound();
  const t = data.take;
  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3">Stock Take {t.no} <StatusBadge status={t.status} /></span>}
        subtitle={`${dmy(t.date)} · ${t.description || "No description"} · ${t.subgroup ?? "All items"} · started by ${t.createdByName}${t.postedByName ? ` · posted by ${t.postedByName}` : ""}`}
      />
      <VarianceReport data={data} canCount={can(user, "st-entry")} />
    </>
  );
}
