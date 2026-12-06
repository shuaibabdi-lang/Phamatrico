import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { DashTabs } from "./filters";
import { SalesTab } from "./sales-tab";
import { PurchaseTab } from "./purchase-tab";
import { AnalysisTab } from "./analysis-tab";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("dash");
  const sp = await searchParams;
  const tab = sp.tab === "purchase" || sp.tab === "analysis" ? sp.tab : "sales";
  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Welcome back, ${user.name}. Every figure below comes from posted documents only.`} />
      <DashTabs tab={tab} />
      {tab === "sales" && <SalesTab orgId={user.orgId} sp={sp} />}
      {tab === "purchase" && <PurchaseTab orgId={user.orgId} sp={sp} />}
      {tab === "analysis" && <AnalysisTab orgId={user.orgId} sp={sp} />}
    </>
  );
}
