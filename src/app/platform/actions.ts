"use server";

import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { randomBytes } from "node:crypto";
import { hashPassword, isPlatformAdmin, requirePlatformAction } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";
import { EMAIL_RE } from "@/lib/format";
import { headers } from "next/headers";
import { appUrl, mailConfigured, sendMail } from "@/lib/mail";
import { provisionOrganization } from "@/lib/provision";
import { passwordLink } from "@/lib/setup-link";

const PLANS = ["Trial", "Basic", "Standard", "Premium", "Enterprise"];
const SETUP_DAYS = 7;

async function sendSetupEmail(email: string, name: string, orgName: string, link: string) {
  if (!mailConfigured()) return false;
  await sendMail(email, `Your Phamatrico account for ${orgName}`,
    `Hello ${name},

Your pharmacy ${orgName} is ready on Phamatrico. Open this link to set your password; it works once and expires in ${SETUP_DAYS} days:

${link}

Your sign-in name is ${email}.`,
    `<p>Hello ${name.replace(/[<>&]/g, "")},</p><p>Your pharmacy <b>${orgName.replace(/[<>&]/g, "")}</b> is ready on Phamatrico. Open this link to set your password; it works once and expires in ${SETUP_DAYS} days:</p><p><a href="${link}">Set my password</a></p><p>Your sign-in name is ${email}.</p>`);
  return true;
}

/** Onboard a pharmacy: organization, default roles and records, and its administrator, who sets a password through a one-time link. */
export async function createPharmacy(input: { orgName: string; adminName: string; email: string; plan: string; catalogue: boolean }) {
  return run<{ orgId: string; link: string; emailed: boolean }>(async () => {
    await requirePlatformAction();
    appUrl(await headers()); // fail before saving anything if links cannot be built
    const orgName = input.orgName.trim(), adminName = input.adminName.trim(), email = input.email.trim().toLowerCase();
    if (!orgName) throw new AppError("Enter the pharmacy or company name.", "orgName");
    if (orgName.length > 80) throw new AppError("The pharmacy name can be at most 80 characters.", "orgName");
    if (!adminName) throw new AppError("Enter the owner's or administrator's name.", "adminName");
    if (!EMAIL_RE.test(email)) throw new AppError("Enter a valid email address. It becomes their sign-in name.", "email");
    if (!PLANS.includes(input.plan)) throw new AppError("Choose a plan from the list.");
    const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (exists) throw new AppError("A user with this email already exists on Phamatrico.", "email");

    // Nobody knows this password: the administrator chooses their own through the setup link.
    const passwordHash = await hashPassword(randomBytes(24).toString("base64url"));
    const { org, user } = await db.transaction(async (tx) => {
      const r = await provisionOrganization(tx, { orgName, adminName, email, passwordHash, loadCatalogue: input.catalogue });
      await tx.update(schema.organizations).set({ plan: input.plan }).where(eq(schema.organizations.id, r.org.id));
      return r;
    });
    const link = await passwordLink(user.id, SETUP_DAYS * 24 * 60, true);
    let emailed = false;
    try { emailed = await sendSetupEmail(email, adminName, orgName, link); } catch { /* the link is still shown to copy */ }
    return { message: `${orgName} is set up.`, data: { orgId: org.id, link, emailed } };
  });
}

/** A fresh setup / password link for any user, e.g. when theirs expired. Earlier unused links stop working. */
export async function newPasswordLink(userId: string) {
  return run<{ link: string; emailed: boolean }>(async () => {
    await requirePlatformAction();
    const [u] = await db.select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, active: schema.users.active, org: schema.organizations.name })
      .from(schema.users).innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId)).where(eq(schema.users.id, userId));
    if (!u) throw new AppError("That user no longer exists.");
    if (!u.active) throw new AppError("Enable this user first.");
    await db.delete(schema.passwordResets).where(and(eq(schema.passwordResets.userId, userId), isNull(schema.passwordResets.usedAt)));
    const link = await passwordLink(userId, SETUP_DAYS * 24 * 60, true);
    let emailed = false;
    try { emailed = await sendSetupEmail(u.email, u.name, u.org, link); } catch { /* shown to copy */ }
    return { message: emailed ? `Link emailed to ${u.email}.` : "Link created. Copy it and send it to the user.", data: { link, emailed } };
  });
}

/** Suspend or reactivate a pharmacy. Suspending ends every session of its users at once. */
export async function setOrgStatus(orgId: string, status: "ACTIVE" | "SUSPENDED", reason: string) {
  return run(async () => {
    const me = await requirePlatformAction();
    if (status !== "ACTIVE" && status !== "SUSPENDED") throw new AppError("Unknown status.");
    if (status === "SUSPENDED" && orgId === me.orgId) throw new AppError("You cannot suspend the pharmacy your own platform account belongs to.");
    const why = reason.trim();
    if (status === "SUSPENDED" && !why) throw new AppError("Give a reason for the suspension. The pharmacy's admin will be told to contact support.", "reason");
    await db.transaction(async (tx) => {
      const [org] = await tx.update(schema.organizations)
        .set({ status, statusReason: status === "SUSPENDED" ? why : "", statusChangedAt: new Date(), statusChangedBy: me.email })
        .where(eq(schema.organizations.id, orgId)).returning({ id: schema.organizations.id });
      if (!org) throw new AppError("That pharmacy no longer exists.");
      if (status === "SUSPENDED") {
        const users = await tx.select({ id: schema.users.id, email: schema.users.email }).from(schema.users).where(eq(schema.users.orgId, orgId));
        const ids = users.filter((u) => !isPlatformAdmin(u.email)).map((u) => u.id);
        if (ids.length) await tx.delete(schema.sessions).where(inArray(schema.sessions.userId, ids));
      }
    });
    return { message: status === "SUSPENDED" ? "Pharmacy suspended. Its users have been signed out." : "Pharmacy reactivated. Its users can sign in again." };
  });
}

export async function saveOrgPlan(orgId: string, plan: string, notes: string) {
  return run(async () => {
    await requirePlatformAction();
    if (!PLANS.includes(plan)) throw new AppError("Choose a plan from the list.");
    if (notes.length > 2000) throw new AppError("Notes can be at most 2,000 characters.");
    const r = await db.update(schema.organizations).set({ plan, notes: notes.trim() }).where(eq(schema.organizations.id, orgId)).returning({ id: schema.organizations.id });
    if (!r.length) throw new AppError("That pharmacy no longer exists.");
    return { message: "Plan and notes saved." };
  });
}

/** Enable or disable one user of any pharmacy. Disabling signs them out. */
export async function setUserActive(userId: string, active: boolean) {
  return run(async () => {
    const me = await requirePlatformAction();
    if (userId === me.id && !active) throw new AppError("You cannot disable your own account.");
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
    if (!u) throw new AppError("That user no longer exists.");
    if (!active) {
      // Keep at least one active administrator in the pharmacy, as the tenant's own Users screen does.
      const admins = await db.select({ id: schema.users.id }).from(schema.users)
        .innerJoin(schema.roles, eq(schema.roles.id, schema.users.roleId))
        .where(and(eq(schema.users.orgId, u.orgId), eq(schema.users.active, true), eq(schema.roles.isAdmin, true), ne(schema.users.id, userId)));
      const [role] = u.roleId ? await db.select({ isAdmin: schema.roles.isAdmin }).from(schema.roles).where(eq(schema.roles.id, u.roleId)) : [];
      if (role?.isAdmin && !admins.length) throw new AppError("This is the pharmacy's only active administrator. Suspend the pharmacy instead.");
    }
    await db.transaction(async (tx) => {
      await tx.update(schema.users).set({ active }).where(eq(schema.users.id, userId));
      if (!active) await tx.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    });
    return { message: active ? `${u.email} can sign in again.` : `${u.email} is disabled and has been signed out.` };
  });
}
