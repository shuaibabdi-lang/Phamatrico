// Creates the first platform admin on a fresh server (public sign-up is disabled).
//   node scripts/create-admin.mjs --email you@company.com --name "Your Name" [--org "Phamatrico HQ"]
// Prints a one-time setup link (valid 24 hours) where the admin chooses their own password. Add the same
// email to PLATFORM_ADMIN_EMAILS and restart, then onboard pharmacies from /platform. APP_URL must be set.
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";
import bcrypt from "bcryptjs";

if (!process.env.DATABASE_URL || !process.env.APP_URL) {
  try { (await import("dotenv")).config({ path: ".env.local", quiet: true }); } catch { /* optional */ }
}
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const email = (arg("email") || "").trim().toLowerCase();
const name = (arg("name") || "").trim();
const orgName = (arg("org") || "Phamatrico HQ").trim();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
  console.error('Usage: node scripts/create-admin.mjs --email you@company.com --name "Your Name" [--org "Phamatrico HQ"]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set."); process.exit(1); }
if (!process.env.APP_URL) { console.error("APP_URL is not set (the site's public address, e.g. https://app.phamatrico.com)."); process.exit(1); }

const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  const [exists] = await sql`select 1 from users where email = ${email}`;
  if (exists) { console.error(`A user with ${email} already exists.`); process.exit(1); }
  // Nobody knows this password; the admin sets their own through the setup link.
  const hash = await bcrypt.hash(randomBytes(24).toString("base64url"), 10);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await sql.begin(async (tx) => {
    const [org] = await tx`insert into organizations (name, plan) values (${orgName}, 'Enterprise') returning id`;
    const [role] = await tx`insert into roles (org_id, name, is_admin, permissions) values (${org.id}, 'Administrator', true, '{}') returning id`;
    const [user] = await tx`insert into users (org_id, email, name, password_hash, role_id) values (${org.id}, ${email}, ${name}, ${hash}, ${role.id}) returning id`;
    await tx`insert into company_profiles (org_id, name, invoice, payment, price_formula) values (${org.id}, ${orgName.toUpperCase()}, '{}', '{}', '{}')`;
    await tx`insert into password_resets (id, user_id, expires_at) values (${tokenHash}, ${user.id}, now() + interval '24 hours')`;
  });
  const link = `${process.env.APP_URL.replace(/\/$/, "")}/reset-password?token=${token}&welcome=1`;
  console.log(`\nCreated ${email} in "${orgName}".\nSet the password here (works once, expires in 24 hours):\n${link}\n`);
  console.log("Make sure this email is in PLATFORM_ADMIN_EMAILS and the app was restarted, then sign in and open /platform.");
} finally {
  await sql.end();
}
