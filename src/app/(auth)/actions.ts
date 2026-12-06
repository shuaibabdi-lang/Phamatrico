"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, destroySession, hashPassword, inWindow, isPlatformAdmin, verifyPassword } from "@/lib/auth";
import { EMAIL_RE } from "@/lib/format";
import { clearFailures, clientIp, LIMITS, lockedFor, recordFailure } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { passwordLink, tokenHash } from "@/lib/setup-link";

export type FormState = { error?: string; email?: string } | undefined;

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address.", email };
  if (!password) return { error: "Enter your password.", email };

  const ip = await clientIp();
  const keys = [`email:${email}`, `ip:${ip}`];
  const wait = await lockedFor(keys);
  if (wait) return { error: `Too many failed sign-in attempts. Try again in ${wait} minute${wait === 1 ? "" : "s"}, or reset your password.`, email };

  const rows = await db
    .select({ user: schema.users, role: schema.roles, org: schema.organizations })
    .from(schema.users)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
    .leftJoin(schema.roles, eq(schema.roles.id, schema.users.roleId))
    .where(eq(schema.users.email, email))
    .limit(1);
  const r = rows[0];
  if (!r || !(await verifyPassword(password, r.user.passwordHash))) {
    await recordFailure([{ key: keys[0], limit: LIMITS.email }, { key: keys[1], limit: LIMITS.ip }]);
    return { error: "Email or password is incorrect.", email };
  }
  await clearFailures([keys[0]]);
  if (!r.user.active) return { error: "This account is disabled. Ask an administrator to enable it.", email };
  if (r.org.status === "SUSPENDED" && !isPlatformAdmin(r.user.email)) {
    return { error: "This pharmacy's Phamatrico account is suspended. Contact Phamatrico support to restore access.", email };
  }
  if (r.role && !r.role.isAdmin && !inWindow(r.role.accessFrom, r.role.accessTo)) {
    return { error: `Sign-in for this account is allowed only between ${r.role.accessFrom} and ${r.role.accessTo}.`, email };
  }
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, r.user.id));
  await createSession(r.user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setTheme(theme: "light" | "dark") {
  (await cookies()).set("pm_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

/* ---------- Forgot / reset password ---------- */

const RESET_MINUTES = 60;

export type ResetState = { error?: string; sent?: boolean; email?: string } | undefined;

/** Always answers the same way, whether or not the email exists, so the form cannot be used to find accounts. */
export async function requestPasswordReset(_: ResetState, form: FormData): Promise<ResetState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Enter the email address you sign in with.", email };
  const key = `reset:${email}`;
  if (await lockedFor([key])) return { sent: true, email };
  await recordFailure([{ key, limit: LIMITS.reset }]); // counts requests: at most 3 links per 15 minutes

  const [u] = await db.select({ id: schema.users.id, name: schema.users.name, active: schema.users.active })
    .from(schema.users).where(eq(schema.users.email, email));
  if (u?.active) {
    try {
      const link = await passwordLink(u.id, RESET_MINUTES);
      await sendMail(email, "Reset your Phamatrico password",
        `Hello ${u.name},

Use this link to choose a new Phamatrico password. It works once and expires in ${RESET_MINUTES} minutes:

${link}

If you did not ask for this, ignore this email; your password stays the same.`,
        `<p>Hello ${u.name.replace(/[<>&]/g, "")},</p><p>Use this link to choose a new Phamatrico password. It works once and expires in ${RESET_MINUTES} minutes:</p><p><a href="${link}">Reset my password</a></p><p>If you did not ask for this, ignore this email; your password stays the same.</p>`);
    } catch (e) {
      console.error("Password reset email failed:", e); // misconfigured APP_URL or SMTP; the answer below stays the same
    }
  }
  return { sent: true, email };
}

export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };
  const id = tokenHash(token);
  const ok = await db.transaction(async (tx) => {
    const [r] = await tx.update(schema.passwordResets).set({ usedAt: new Date() })
      .where(and(eq(schema.passwordResets.id, id), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())))
      .returning({ userId: schema.passwordResets.userId });
    if (!r) return null;
    const [u] = await tx.update(schema.users).set({ passwordHash: await hashPassword(password) })
      .where(eq(schema.users.id, r.userId)).returning({ email: schema.users.email });
    await tx.delete(schema.sessions).where(eq(schema.sessions.userId, r.userId)); // sign out everywhere
    await tx.delete(schema.passwordResets).where(and(eq(schema.passwordResets.userId, r.userId), isNull(schema.passwordResets.usedAt)));
    return u;
  });
  if (!ok) return { error: "This link has expired or was already used. Ask for a new one, or ask whoever set up your account to send a new link." };
  await clearFailures([`email:${ok.email}`]);
  redirect("/login?reset=1");
}
