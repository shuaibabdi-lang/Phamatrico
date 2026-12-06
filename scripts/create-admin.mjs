// Creates the first platform admin on a fresh server (public sign-up is disabled).
//   node scripts/create-admin.mjs --email you@company.com --name "Your Name" [--org "Phamatrico HQ"]
// Prints a one-time password; sign in and change it from the user menu. Then add the same email to
// PLATFORM_ADMIN_EMAILS and restart, and onboard pharmacies from /platform.
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import bcrypt from "bcryptjs";

if (!process.env.DATABASE_URL) {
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

const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  const [exists] = await sql`select 1 from users where email = ${email}`;
  if (exists) { console.error(`A user with ${email} already exists.`); process.exit(1); }
  const password = randomBytes(12).toString("base64url");
  const hash = await bcrypt.hash(password, 10);
  await sql.begin(async (tx) => {
    const [org] = await tx`insert into organizations (name, plan) values (${orgName}, 'Enterprise') returning id`;
    const [role] = await tx`insert into roles (org_id, name, is_admin, permissions) values (${org.id}, 'Administrator', true, '{}') returning id`;
    await tx`insert into users (org_id, email, name, password_hash, role_id) values (${org.id}, ${email}, ${name}, ${hash}, ${role.id})`;
    await tx`insert into company_profiles (org_id, name, invoice, payment, price_formula) values (${org.id}, ${orgName.toUpperCase()}, '{}', '{}', '{}')`;
  });
  console.log(`\nCreated ${email} in "${orgName}".\nOne-time password: ${password}\n`);
  console.log("Next: add this email to PLATFORM_ADMIN_EMAILS, restart the app, sign in, and change the password from the user menu.");
} finally {
  await sql.end();
}
