import Link from "next/link";
import { orgList, platformOverview, signupsByMonth } from "@/lib/platform";
import { dmy, kshWhole, money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { GroupedBars } from "@/components/charts";
import { OrgFilters } from "./org-filters";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card card-pad">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted">{sub}</div>
    </div>
  );
}

export default async function PlatformHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [o, months, orgs] = await Promise.all([platformOverview(), signupsByMonth(), orgList(sp.q ?? "", sp.status ?? "")]);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Pharmacies on Phamatrico"
        subtitle="Every pharmacy you have onboarded, how much it uses the system, and its account status."
        actions={<Link href="/platform/new" className="btn btn-primary">+ Add pharmacy</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Pharmacies" value={o.orgs.toLocaleString()} sub={`${o.active} active · ${o.suspended} suspended`} />
        <Tile label="New in 30 days" value={o.new30.toLocaleString()} sub="Pharmacies added in the last 30 days" />
        <Tile label="Users" value={o.users.toLocaleString()} sub={`${o.active_users} enabled · ${o.seen7} pharmacies signed in this week`} />
        <Tile label="Sales this month" value={kshWhole(o.sales_month)} sub={`${o.docs_month.toLocaleString()} posted invoices across all pharmacies`} />
      </div>
      <section className="card card-pad">
        <h2 className="h2 mb-3">Pharmacies added per month <span className="text-xs font-normal text-muted">last 12 months</span></h2>
        <GroupedBars
          labels={months.map((m) => `${MON[Number(m.ym.slice(5)) - 1]} ${m.ym.slice(2, 4)}`)}
          series={[{ name: "Pharmacies added", color: "var(--series-1)", values: months.map((m) => m.n) }]}
          height={200} unit="" empty="No pharmacies added in the last 12 months."
        />
      </section>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className="h2">All pharmacies <span className="text-xs font-normal text-muted">({orgs.length})</span></h2>
          <OrgFilters q={sp.q ?? ""} status={sp.status ?? ""} />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>Pharmacy</th><th>Owner</th><th>Plan</th><th>Status</th><th className="num">Users</th><th className="num">Items</th><th className="num">Posted docs</th><th className="num">Sales 30 days</th><th>Last sign-in</th><th>Joined</th></tr>
            </thead>
            <tbody>
              {orgs.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/platform/orgs/${r.id}`} className="link">{r.name}</Link></td>
                  <td className="text-muted">{r.owner ?? "—"}</td>
                  <td>{r.plan}</td>
                  <td><span className={`badge ${r.status === "ACTIVE" ? "badge-posted" : "badge-draft"}`}>{r.status === "ACTIVE" ? "Active" : "Suspended"}</span></td>
                  <td className="num">{r.users}</td>
                  <td className="num">{r.items.toLocaleString()}</td>
                  <td className="num">{r.docs.toLocaleString()}</td>
                  <td className="num">{money(r.sales30)}</td>
                  <td className="whitespace-nowrap">{r.last_seen ? dmy(r.last_seen.slice(0, 10)) : "Never"}</td>
                  <td className="whitespace-nowrap">{dmy(r.created)}</td>
                </tr>
              ))}
              {!orgs.length && <tr><td colSpan={10} className="py-8 text-center text-muted">No pharmacies match.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
