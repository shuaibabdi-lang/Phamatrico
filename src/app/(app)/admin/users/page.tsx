import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { UsersRoles } from "./users-roles";

export const metadata: Metadata = { title: "Users & Roles" };

export default async function UsersPage() {
  const me = await requirePage("sec-users");
  const [users, roles] = await Promise.all([
    db.select().from(schema.users).where(eq(schema.users.orgId, me.orgId)),
    db.select().from(schema.roles).where(eq(schema.roles.orgId, me.orgId)),
  ]);
  return (
    <>
      <PageHeader
        title="Users & Roles"
        subtitle="Each user signs in with an email and password, and sees only the screens their role allows. Passwords are stored as hashes."
      />
      <UsersRoles
        meId={me.id}
        users={users
          .map((u) => ({ id: u.id, name: u.name, email: u.email, roleId: u.roleId, active: u.active, lastLoginAt: u.lastLoginAt?.toISOString() ?? null }))
          .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))}
        roles={roles
          .map((r) => ({ id: r.id, name: r.name, isAdmin: r.isAdmin, permissions: r.permissions, from: r.accessFrom ?? "", to: r.accessTo ?? "" }))
          .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.name.localeCompare(b.name))}
      />
    </>
  );
}
