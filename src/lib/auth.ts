import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { SCREENS } from "./permissions";
import { AppError } from "./errors";
import { TZ } from "./format";

const COOKIE = "pm_session";
const SESSION_DAYS = 7;

/** Platform owners: set PLATFORM_ADMIN_EMAILS (comma-separated) in the environment. No screen can grant this. */
export function isPlatformAdmin(email: string) {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  jar.delete(COOKIE);
}

/* ---------- Access hours (role window, may run past midnight; start inclusive, end exclusive) ---------- */

const minsOf = (hm?: string | null) => {
  const m = String(hm ?? "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
export function nowMinutes() {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date()).split(":").map(Number);
  return (h % 24) * 60 + m;
}
export function inWindow(from?: string | null, to?: string | null, now = nowMinutes()) {
  const a = minsOf(from), b = minsOf(to);
  if (a === null || b === null || a === b) return true;
  return a < b ? now >= a && now < b : now >= a || now < b;
}

/* ---------- Current user ---------- */

export type CurrentUser = {
  id: string; orgId: string; orgName: string; email: string; name: string; display: string;
  roleId: string | null; roleName: string; isAdmin: boolean; permissions: string[];
  accessFrom: string | null; accessTo: string | null; platformAdmin: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: schema.users, role: schema.roles, org: schema.organizations })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
    .leftJoin(schema.roles, eq(schema.roles.id, schema.users.roleId))
    .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const r = rows[0];
  if (!r || !r.user.active) return null;
  const platformAdmin = isPlatformAdmin(r.user.email);
  if (r.org.status === "SUSPENDED" && !platformAdmin) return null;
  const isAdmin = !!r.role?.isAdmin;
  if (!isAdmin && !inWindow(r.role?.accessFrom, r.role?.accessTo)) return null;
  return {
    id: r.user.id, orgId: r.user.orgId, orgName: r.org.name, email: r.user.email, name: r.user.name,
    display: (r.user.name || r.user.email.split("@")[0]).toUpperCase(),
    roleId: r.user.roleId, roleName: r.role?.name ?? "(role removed)", isAdmin,
    permissions: r.role?.permissions ?? [], accessFrom: r.role?.accessFrom ?? null, accessTo: r.role?.accessTo ?? null,
    platformAdmin,
  };
});

export function can(user: CurrentUser, key: string) {
  return user.isAdmin || user.permissions.includes(key);
}
export function firstScreen(user: CurrentUser) {
  return SCREENS.find((s) => can(user, s.key))?.href ?? "/no-access";
}

/** For pages: sends to login, or to the first permitted screen. */
export async function requirePage(key?: string) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (key && !can(user, key)) redirect(firstScreen(user) === "/no-access" ? "/no-access" : firstScreen(user));
  return user;
}

/** For server actions: throws a user-facing error. Pass several keys to accept any of them. */
export async function requireAction(...keys: string[]) {
  const user = await getCurrentUser();
  if (!user) throw new AppError("Your session has ended. Sign in again.");
  if (keys.length && !keys.some((k) => can(user, k))) throw new AppError("Your role does not give you access to this screen.");
  return user;
}

/* ---------- Posting verification ---------- */

export type Verification = { username: string; password: string };

/**
 * Any active user of the organization may authorise a post (supervisor override), matched by
 * email, name or email prefix. With selfOnly the credentials must be the signed-in user's own.
 * Returns the display name of the verifying user, which is stored as postedBy.
 */
export async function verifyPoster(user: CurrentUser, v: Verification | undefined, label: string, selfOnly = false) {
  const key = String(v?.username ?? "").trim().toLowerCase();
  const pw = String(v?.password ?? "");
  if (!key || !pw) throw new AppError("Username or password is incorrect.", "verify");
  const all = await db.select().from(schema.users).where(eq(schema.users.orgId, user.orgId));
  const found = all.find(
    (u) => u.email.toLowerCase() === key || u.name.toLowerCase() === key || u.email.split("@")[0].toLowerCase() === key,
  );
  if (!found || !found.active || !(await verifyPassword(pw, found.passwordHash))) {
    throw new AppError("Username or password is incorrect.", "verify");
  }
  if (selfOnly && found.id !== user.id) throw new AppError(`Enter your own username and password to ${label}.`, "verify");
  return (found.name || found.email.split("@")[0]).toUpperCase();
}

/** For the owner console: only platform admins; everyone else gets a 404-like redirect. */
export async function requirePlatform() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.platformAdmin) redirect("/");
  return user;
}
export async function requirePlatformAction() {
  const user = await getCurrentUser();
  if (!user?.platformAdmin) throw new AppError("Only platform administrators can do this.");
  return user;
}
