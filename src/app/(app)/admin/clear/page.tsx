import type { Metadata } from "next";
import { db } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { clearPlan } from "./plan";
import { ClearButton } from "./clear-button";

export const metadata: Metadata = { title: "Clear Posted Records" };

export default async function ClearPage() {
  const me = await requirePage("sec-clear");
  const plan = await clearPlan(db, me.orgId);
  const total = plan.reduce((a, p) => a + p.count, 0);
  return (
    <>
      <PageHeader
        title="Clear Posted Records"
        subtitle="Removes every posted document and every posted stock movement. Drafts, items, suppliers, customers, company details and users are kept. Balances and stock on hand are worked out from what remains. A backup file downloads, and this cannot be undone in the app. You confirm with your own password."
      />
      <div className="card max-w-xl">
        <table className="tbl">
          <thead><tr><th>Records</th><th className="num">Count</th></tr></thead>
          <tbody>
            {plan.map((p) => <tr key={p.label}><td>{p.label}</td><td className="num">{p.count.toLocaleString()}</td></tr>)}
            <tr className="font-bold"><td>Total</td><td className="num">{total.toLocaleString()}</td></tr>
          </tbody>
        </table>
        <div className="p-4">
          <ClearButton total={total} summary={plan.filter((p) => p.count).map((p) => `${p.label}: ${p.count}`).join("; ")} />
        </div>
      </div>
    </>
  );
}
