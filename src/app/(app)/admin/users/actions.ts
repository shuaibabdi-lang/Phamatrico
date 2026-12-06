"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashPassword, inWindow, requireAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { EMAIL_RE } from "@/lib/format";
import { ALL_KEYS, SCREENS } from "@/lib/permissions";

const KEY = "sec-users";

async function activeAdminCount(orgId: string, exceptUserId?: string) {
  const rows = await db.select({ n: sql<number>`count(*)::int` })
    .from(schema.users).innerJoin(schema.roles, eq(schema.roles.id, schema.users.roleId))
    .where(and(eq(schema.users.orgId, orgId), eq(schema.users.active, true), eq(schema.roles.isAdmin, true),
      exceptUserId ? ne(schema.users.id, exceptUserId) : undefined));
  return rows[0].n;
}

async function roleOf(orgId: string, roleId: string) {
  const [r] = await db.select().from(schema.roles).where(and(eq(schema.roles.orgId, orgId), eq(schema.roles.id, roleId)));
  return r;
}

export async function addUser(input: { name: string; email: string; roleId: string; password: string; confirm: string }) {
  return run(async () => {
    const me = await requireAction(KEY);
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name) throw new AppError("Enter the user's name.");
    if (!EMAIL_RE.test(email)) throw new AppError("Enter a valid email address. It is the sign-in name.");
    const role = input.roleId && (await roleOf(me.orgId, input.roleId));
    if (!role) throw new AppError("Choose a role.");
    if (role.isAdmin && !me.isAdmin) throw new AppError("Only an administrator can create administrators.");
    if (input.password.length < 8) throw new AppError("Password must be at least 8 characters.");
    if (input.password !== input.confirm) throw new AppError("The two passwords do not match.");
    const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (exists) throw new AppError("A user with this email already exists.");
    await db.insert(schema.users).values({ orgId: me.orgId, name, email, roleId: role.id, passwordHash: await hashPassword(input.password) });
    return { message: "User added. They can sign in with this email and password." };
  });
}

export async function updateUser(input: { id: string; name: string; roleId: string; active: boolean; password: string; confirm: string }) {
  return run(async () => {
    const me = await requireAction(KEY);
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.orgId, me.orgId), eq(schema.users.id, input.id)));
    if (!u) throw new AppError("This user no longer exists.");
    const name = input.name.trim();
    if (!name) throw new AppError("Enter the name.");
    const role = await roleOf(me.orgId, input.roleId);
    if (!role) throw new AppError("Choose a role.");
    const self = u.id === me.id;
    if (self && !input.active) throw new AppError("You cannot disable the account you are signed in with.");
    if (self && role.id !== u.roleId) throw new AppError("You cannot change the role of the account you are signed in with.");
    if (role.isAdmin && role.id !== u.roleId && !me.isAdmin) throw new AppError("Only an administrator can create administrators.");
    if (input.password && input.password.length < 8) throw new AppError("The new password must be at least 8 characters.");
    if (input.password !== input.confirm) throw new AppError("The two new passwords do not match.");
    const old = u.roleId ? await roleOf(me.orgId, u.roleId) : undefined;
    if (old?.isAdmin && u.active && (!role.isAdmin || !input.active) && (await activeAdminCount(me.orgId, u.id)) < 1) {
      throw new AppError("At least one active administrator is needed.");
    }
    await db.update(schema.users).set({
      name, roleId: role.id, active: input.active,
      ...(input.password ? { passwordHash: await hashPassword(input.password) } : {}),
    }).where(eq(schema.users.id, u.id));
    if (!input.active || input.password) await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
    return { message: `Saved ${name}.` };
  });
}

export async function deleteUser(id: string) {
  return run(async () => {
    const me = await requireAction(KEY);
    if (id === me.id) throw new AppError("You cannot delete the account you are signed in with.");
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.orgId, me.orgId), eq(schema.users.id, id)));
    if (!u) throw new AppError("This user no longer exists.");
    const role = u.roleId ? await roleOf(me.orgId, u.roleId) : undefined;
    if (role?.isAdmin && u.active && (await activeAdminCount(me.orgId, u.id)) < 1) throw new AppError("At least one active administrator is needed.");
    await db.delete(schema.users).where(eq(schema.users.id, id));
    return { message: "User deleted." };
  });
}

export async function saveRole(input: { id?: string; name: string; from: string; to: string; permissions: string[] }) {
  return run(async () => {
    const me = await requireAction(KEY);
    const name = input.name.trim();
    if (!name) throw new AppError("Enter a role name.");
    const existing = input.id ? await roleOf(me.orgId, input.id) : undefined;
    if (input.id && !existing) throw new AppError("This role no longer exists.");
    if (existing?.isAdmin) throw new AppError("The Administrator role always has every screen. It cannot be changed or removed.");
    const all = await db.select().from(schema.roles).where(eq(schema.roles.orgId, me.orgId));
    if (all.some((r) => r.id !== input.id && r.name.toLowerCase() === name.toLowerCase())) throw new AppError("A role with this name already exists.");
    const permissions = input.permissions.filter((p) => ALL_KEYS.includes(p));
    if (!permissions.some((p) => SCREENS.some((s) => s.key === p))) throw new AppError("Tick at least one screen.");
    const from = input.from || null, to = input.to || null;
    if (!!from !== !!to) throw new AppError("Set both the start and the end time, or leave both blank.");
    if (from && from === to) throw new AppError("The start and end time cannot be the same.");
    if (existing && me.roleId === existing.id) {
      if (from && !inWindow(from, to)) throw new AppError("This would sign you out now. Choose hours that include the current time.");
      if (!permissions.includes(KEY)) throw new AppError("This would remove your own access to Users & Roles.");
    }
    if (existing) {
      await db.update(schema.roles).set({ name, permissions, accessFrom: from, accessTo: to }).where(eq(schema.roles.id, existing.id));
      return { message: `Saved ${name}.` };
    }
    await db.insert(schema.roles).values({ orgId: me.orgId, name, permissions, accessFrom: from, accessTo: to });
    return { message: `Created ${name}.` };
  });
}

export async function deleteRole(id: string) {
  return run(async () => {
    const me = await requireAction(KEY);
    const role = await roleOf(me.orgId, id);
    if (!role) throw new AppError("This role no longer exists.");
    if (role.isAdmin) throw new AppError("The Administrator role cannot be removed.");
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(eq(schema.users.roleId, id));
    if (n > 0) throw new AppError(`This role has ${n} user${n === 1 ? "" : "s"}. Move them to another role first.`);
    await db.delete(schema.roles).where(eq(schema.roles.id, id));
    return { message: "Role deleted." };
  });
}
