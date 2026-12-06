import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatform } from "@/lib/auth";
import { orgDetail } from "@/lib/platform";
import { dmy, kshWhole, money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { GroupedBars } from "@/components/charts";
import { OrgControls, SetupLinkButton, UserToggle } from "./controls";

const UUID = /^[0-9a-f-]{36}$/i;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const stamp = (t: string | null) => (t ? `${dmy(t.slice(0, 10))} ${t.slice(11, 16)}` : "Never");

export default async function OrgPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatform();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const d = await orgDetail(id);
  if (!d) notFound();
  const { org, users, counts, days, sales } = d;
  const total30 = sales.reduce((a, v) => a + v, 0);
  const usage: [string, number][] = [
    ["Items", counts.items], ["Customers", counts.customers], ["Suppliers", counts.suppliers],
    ["Posted sales documents", counts.sales_docs], ["Posted purchase documents", counts.purchase_docs],
    ["Posted receipts & payments", counts.cash_docs], ["Posted expenses", counts.expenses], ["Stock movements", counts.movements],
  ];

  return (
    <div className="space-y-5">
      <Link href="/platform" className="link text-sm">← All pharmacies</Link>
      <PageHeader
        title={<span className="flex items-center gap-3">{org.name}<span className={`badge ${org.status === "ACTIVE" ? "badge-posted" : "badge-draft"}`}>{org.status === "ACTIVE" ? "Active" : "Suspended"}</span></span>}
        subtitle={`Joined ${dmy(org.created.slice(0, 10))} · ${org.plan} plan${org.phone ? ` · ${org.phone}` : ""}${org.email ? ` · ${org.email}` : ""}${org.town ? ` · ${org.town}` : ""}`}
      />
      {org.status === "SUSPENDED" && (
        <p className="msg-error">Suspended {org.status_changed_at ? `on ${stamp(org.status_changed_at)}` : ""}{org.status_changed_by ? ` by ${org.status_changed_by}` : ""}. Reason: {org.status_reason || "none given"}.</p>
      )}
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card card-pad xl:col-span-2">
          <h2 className="h2 mb-1">Sales, last 30 days</h2>
          <p className="mb-3 text-sm text-muted">{kshWhole(total30)} after credit notes</p>
          <GroupedBars
            labels={days.map((x) => `${Number(x.slice(8))} ${MON[Number(x.slice(5, 7)) - 1]}`)}
            series={[{ name: "Sales", color: "var(--series-1)", values: sales }]}
            height={200} empty="No posted sales in the last 30 days."
          />
        </section>
        <OrgControls orgId={org.id} status={org.status} plan={org.plan} notes={org.notes} own={org.id === me.orgId} />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card overflow-hidden">
          <h2 className="h2 px-5 pt-5">Usage</h2>
          <table className="tbl mt-3">
            <tbody>{usage.map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v.toLocaleString()}</td></tr>)}</tbody>
          </table>
        </section>
        <section className="card overflow-hidden xl:col-span-2">
          <h2 className="h2 px-5 pt-5">Users <span className="text-xs font-normal text-muted">({users.length})</span></h2>
          <div className="overflow-x-auto">
            <table className="tbl mt-3">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td className="text-muted">{u.email}</td>
                    <td>{u.role ?? "(none)"}{u.is_admin && <span className="badge badge-muted ml-1">Admin</span>}</td>
                    <td className="whitespace-nowrap">{u.last_login ? stamp(u.last_login) : <span className="text-warn">Not signed in yet</span>}</td>
                    <td><span className={`badge ${u.active ? "badge-posted" : "badge-draft"}`}>{u.active ? "Enabled" : "Disabled"}</span></td>
                    <td className="text-right">{u.id !== me.id && <span className="inline-flex items-start gap-2"><SetupLinkButton userId={u.id} email={u.email} /><UserToggle userId={u.id} active={u.active} email={u.email} /></span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p className="text-xs text-muted">Figures count posted documents only. Sales are invoice totals less credit notes. Total: KSh {money(total30)}.</p>
    </div>
  );
}
