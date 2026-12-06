"use server";

import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { InvoiceAppearance, PaymentDetails } from "@/db/schema";
import { requireAction } from "@/lib/auth";
import { DEFAULT_INVOICE } from "@/lib/company";
import { AppError, run } from "@/lib/errors";
import { EMAIL_RE } from "@/lib/format";

export type CompanyInput = {
  name: string; kraPin: string; email: string; phone: string; pobox: string; address: string; web: string;
  closedTo: string; logo: string;
};

export async function saveCompany(input: CompanyInput) {
  return run(async () => {
    const me = await requireAction("co-details");
    const name = input.name.trim();
    if (!name) throw new AppError("Company name is required.");
    if (name.length > 80) throw new AppError("Company name can be at most 80 characters.");
    const email = input.email.trim();
    if (email && !EMAIL_RE.test(email)) throw new AppError("Check the email address.");
    if (input.logo && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(input.logo)) throw new AppError("That file is not an image.");
    if (input.logo.length > 600_000) throw new AppError("The logo is too large. Try a smaller image.");
    if (input.closedTo && !/^\d{4}-\d{2}-\d{2}$/.test(input.closedTo)) throw new AppError("Enter a valid closing date.");
    await db.update(schema.companyProfiles).set({
      name, kraPin: input.kraPin.trim().toUpperCase(), email, phone: input.phone.trim(), pobox: input.pobox.trim(),
      address: input.address.trim(), web: input.web.trim(), closedTo: input.closedTo || null, logo: input.logo,
    }).where(eq(schema.companyProfiles.orgId, me.orgId));
    await db.update(schema.organizations).set({ name }).where(eq(schema.organizations.id, me.orgId));
    return { message: "Company details saved." };
  });
}

export async function saveInvoiceAppearance(inv: InvoiceAppearance, pay: PaymentDetails) {
  return run(async () => {
    const me = await requireAction("co-invoice");
    const clean: InvoiceAppearance = {
      titleCash: inv.titleCash.trim() || DEFAULT_INVOICE.titleCash,
      titleSales: inv.titleSales.trim() || DEFAULT_INVOICE.titleSales,
      batch: !!inv.batch, bonus: !!inv.bonus, disc: !!inv.disc, vat: !!inv.vat, due: !!inv.due, ref: !!inv.ref,
      outstanding: !!inv.outstanding, sigs: !!inv.sigs,
      terms: [0, 1, 2, 3].map((i) => String(inv.terms[i] ?? "").trim()),
      sig: [0, 1, 2, 3].map((i) => String(inv.sig[i] ?? "").trim() || DEFAULT_INVOICE.sig[i]),
    };
    const cleanPay: PaymentDetails = {
      bank: pay.bank.trim(), accName: pay.accName.trim(), accNo: pay.accNo.trim(), paybill: pay.paybill.trim(), paybillAcc: pay.paybillAcc.trim(),
    };
    await db.update(schema.companyProfiles).set({ invoice: clean, payment: cleanPay }).where(eq(schema.companyProfiles.orgId, me.orgId));
    return { message: "Invoice appearance saved." };
  });
}

export async function saveReps(reps: { id?: string; name: string; target: number }[]) {
  return run(async () => {
    const me = await requireAction("co-reps");
    const seen = new Set<string>();
    for (const r of reps) {
      r.name = r.name.trim();
      if (!r.name) throw new AppError("Every representative needs a name.");
      if (r.name.length > 40) throw new AppError("A representative name can be at most 40 characters.");
      const k = r.name.toLowerCase();
      if (seen.has(k)) throw new AppError(`"${r.name}" appears twice.`);
      seen.add(k);
      if (!(Number(r.target) >= 0)) throw new AppError("Targets cannot be negative.");
    }
    await db.transaction(async (tx) => {
      const keep = reps.filter((r) => r.id).map((r) => r.id!);
      await tx.delete(schema.salesReps).where(and(eq(schema.salesReps.orgId, me.orgId),
        keep.length ? notInArray(schema.salesReps.id, keep) : undefined));
      // Rename in two steps so swapping names does not trip the unique index.
      if (keep.length) {
        for (const r of reps.filter((x) => x.id)) {
          await tx.update(schema.salesReps).set({ name: `__tmp_${r.id}` }).where(and(eq(schema.salesReps.orgId, me.orgId), inArray(schema.salesReps.id, [r.id!])));
        }
      }
      for (const r of reps) {
        if (r.id) await tx.update(schema.salesReps).set({ name: r.name, target: Number(r.target) }).where(eq(schema.salesReps.id, r.id));
        else await tx.insert(schema.salesReps).values({ orgId: me.orgId, name: r.name, target: Number(r.target) });
      }
    });
    return { message: "Sales representatives saved." };
  });
}
