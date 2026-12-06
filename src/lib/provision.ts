import "server-only";
import { schema, type Tx } from "@/db";
import { DEFAULT_ROLES } from "./permissions";
import { DEFAULT_FORMULA, DEFAULT_INVOICE, DEFAULT_PAYMENT } from "./company";
import { nextNo } from "./numbering";
import seedItems from "@/db/seed-items.json";

/** Create everything a new pharmacy organization needs. Returns the Administrator role id. */
export async function provisionOrganization(
  tx: Tx,
  input: { orgName: string; adminName: string; email: string; passwordHash: string; loadCatalogue: boolean },
) {
  const [org] = await tx.insert(schema.organizations).values({ name: input.orgName }).returning();
  const roles = await tx
    .insert(schema.roles)
    .values(DEFAULT_ROLES.map((r) => ({ ...r, orgId: org.id })))
    .returning();
  const admin = roles.find((r) => r.isAdmin)!;
  const [user] = await tx
    .insert(schema.users)
    .values({ orgId: org.id, email: input.email, name: input.adminName, passwordHash: input.passwordHash, roleId: admin.id })
    .returning();

  await tx.insert(schema.companyProfiles).values({
    orgId: org.id,
    name: input.orgName.toUpperCase(),
    email: input.email,
    address: "Nairobi, Kenya",
    invoice: DEFAULT_INVOICE,
    payment: DEFAULT_PAYMENT,
    priceFormula: DEFAULT_FORMULA,
  });
  await tx.insert(schema.salesReps).values({ orgId: org.id, name: input.adminName.toUpperCase(), target: 0 });
  await tx.insert(schema.cashbookAccounts).values({ orgId: org.id, name: "CASH IN HAND", type: "CASH" });

  // Walk-in customer for over-the-counter cash invoices.
  await tx.insert(schema.customers).values({
    orgId: org.id, code: await nextNo(tx, org.id, "customer"), name: "CASH CUSTOMER (NR)",
    customerType: "cash", registered: false, payTerm: "Cash on Delivery",
  });

  if (input.loadCatalogue) {
    const rows = (seedItems as [string, string, number, string][]).map(([code, description, packSize, subgroup]) => ({
      orgId: org.id, code, description, packSize, subgroup,
    }));
    for (let i = 0; i < rows.length; i += 500) await tx.insert(schema.items).values(rows.slice(i, i + 500));
  }
  return { org, user };
}
