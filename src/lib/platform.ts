import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { addDays, firstOfMonth, today } from "./format";

/* Cross-tenant queries for the platform owner console. Never import these into tenant screens. */

const SALES = sql`case when d.kind = 'CREDIT_NOTE' then -d.amount else d.amount end`;

export async function platformOverview() {
  const t = today(), m = firstOfMonth(t), d30 = addDays(t, -29), d7 = addDays(t, -6);
  const [o] = await db.execute<{
    orgs: number; active: number; suspended: number; new30: number; users: number; active_users: number; seen7: number;
    sales_month: string; docs_month: number;
  }>(sql`
    select
      (select count(*) from organizations)::int as orgs,
      (select count(*) from organizations where status = 'ACTIVE')::int as active,
      (select count(*) from organizations where status = 'SUSPENDED')::int as suspended,
      (select count(*) from organizations where created_at::date >= ${d30})::int as new30,
      (select count(*) from users)::int as users,
      (select count(*) from users where active)::int as active_users,
      (select count(distinct org_id) from users where last_login_at::date >= ${d7})::int as seen7,
      (select coalesce(sum(${SALES}), 0) from sales_docs d
        where d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV','CREDIT_NOTE') and d.date >= ${m}) as sales_month,
      (select count(*) from sales_docs d
        where d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV') and d.date >= ${m})::int as docs_month`);
  return { ...o, sales_month: Number(o.sales_month) };
}

/** New pharmacies per month over the last 12 months (oldest first). */
export async function signupsByMonth() {
  const rows = await db.execute<{ ym: string; n: number }>(sql`
    select to_char(created_at at time zone 'Africa/Nairobi', 'YYYY-MM') as ym, count(*)::int as n
    from organizations where created_at > now() - interval '12 months' group by 1`);
  const map = new Map(rows.map((r) => [r.ym, r.n]));
  const t = today();
  let y = Number(t.slice(0, 4)), mo = Number(t.slice(5, 7));
  const out: { ym: string; n: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const ym = `${y}-${String(mo).padStart(2, "0")}`;
    out.unshift({ ym, n: map.get(ym) ?? 0 });
    if (--mo === 0) { mo = 12; y--; }
  }
  return out;
}

export type OrgRow = {
  id: string; name: string; status: "ACTIVE" | "SUSPENDED"; plan: string; created: string; owner: string | null;
  users: number; items: number; docs: number; sales30: number; last_seen: string | null;
};

export async function orgList(search = "", status = ""): Promise<OrgRow[]> {
  const d30 = addDays(today(), -29);
  const like = `%${search.trim()}%`;
  const rows = await db.execute<Omit<OrgRow, "sales30"> & { sales30: string }>(sql`
    select o.id, o.name, o.status, o.plan, o.created_at::date::text as created,
      (select u.email from users u join roles r on r.id = u.role_id where u.org_id = o.id and r.is_admin order by u.created_at limit 1) as owner,
      (select count(*) from users u where u.org_id = o.id)::int as users,
      (select count(*) from items i where i.org_id = o.id)::int as items,
      (select count(*) from sales_docs d where d.org_id = o.id and d.status = 'POSTED')::int
        + (select count(*) from purchase_docs p where p.org_id = o.id and p.status = 'POSTED')::int as docs,
      (select coalesce(sum(${SALES}), 0) from sales_docs d
        where d.org_id = o.id and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV','CREDIT_NOTE') and d.date >= ${d30}) as sales30,
      (select max(u.last_login_at)::text from users u where u.org_id = o.id) as last_seen
    from organizations o
    where (${search.trim()} = '' or o.name ilike ${like}
           or exists (select 1 from users u where u.org_id = o.id and u.email ilike ${like}))
      and (${status} = '' or o.status = ${status})
    order by o.created_at desc`);
  return rows.map((r) => ({ ...r, sales30: Number(r.sales30) }));
}

export async function orgDetail(orgId: string) {
  const [org] = await db.execute<{
    id: string; name: string; status: "ACTIVE" | "SUSPENDED"; plan: string; notes: string; status_reason: string;
    status_changed_at: string | null; status_changed_by: string | null; created: string;
    phone: string | null; email: string | null; town: string | null;
  }>(sql`
    select o.id, o.name, o.status, o.plan, o.notes, o.status_reason, o.status_changed_at::text, o.status_changed_by,
      o.created_at::text as created, c.phone, c.email, c.address as town
    from organizations o left join company_profiles c on c.org_id = o.id where o.id = ${orgId}`);
  if (!org) return null;

  const users = await db.execute<{ id: string; name: string; email: string; role: string | null; is_admin: boolean | null; active: boolean; last_login: string | null; created: string }>(sql`
    select u.id, u.name, u.email, r.name as role, r.is_admin, u.active, u.last_login_at::text as last_login, u.created_at::date::text as created
    from users u left join roles r on r.id = u.role_id where u.org_id = ${orgId} order by u.created_at`);

  const [c] = await db.execute<Record<string, number>>(sql`
    select
      (select count(*) from items where org_id = ${orgId})::int as items,
      (select count(*) from customers where org_id = ${orgId})::int as customers,
      (select count(*) from suppliers where org_id = ${orgId})::int as suppliers,
      (select count(*) from sales_docs where org_id = ${orgId} and status = 'POSTED')::int as sales_docs,
      (select count(*) from purchase_docs where org_id = ${orgId} and status = 'POSTED')::int as purchase_docs,
      (select count(*) from cash_transactions where org_id = ${orgId} and status = 'POSTED')::int as cash_docs,
      (select count(*) from expenses where org_id = ${orgId} and status = 'POSTED')::int as expenses,
      (select count(*) from stock_movements where org_id = ${orgId})::int as movements`);

  const t = today();
  const daily = await db.execute<{ date: string; s: string }>(sql`
    select d.date::text as date, sum(${SALES}) as s from sales_docs d
    where d.org_id = ${orgId} and d.status = 'POSTED' and d.kind in ('CASH_INV','SALES_INV','CREDIT_NOTE') and d.date >= ${addDays(t, -29)}
    group by 1`);
  const byDay = new Map(daily.map((r) => [r.date, Number(r.s)]));
  const days = Array.from({ length: 30 }, (_, i) => addDays(t, i - 29));
  const sales = days.map((d) => byDay.get(d) ?? 0);

  return { org, users: [...users], counts: c, days, sales };
}
