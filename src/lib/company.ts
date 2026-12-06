import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema, type Executor } from "@/db";
import type { InvoiceAppearance, PaymentDetails, PriceFormula } from "@/db/schema";
import { AppError } from "./errors";
import { dmy } from "./format";

export const DEFAULT_INVOICE: InvoiceAppearance = {
  titleCash: "CASH INVOICE",
  titleSales: "SALES INVOICE",
  batch: true, bonus: true, disc: true, vat: true, due: true, ref: true, outstanding: true, sigs: true,
  terms: [
    "Goods once sold are not refundable.",
    "{payment}",
    "For any queries, contact us on the above numbers.",
    "Check batch numbers, expiry dates and quantities on delivery. Report shortages or damage within 24 hours.",
  ],
  sig: ["Goods removed by", "Confirmed by", "Delivered by", "Received by"],
};
export const DEFAULT_PAYMENT: PaymentDetails = { bank: "", accName: "", accNo: "", paybill: "", paybillAcc: "" };
export const DEFAULT_FORMULA: PriceFormula = { basis: "avg", minX: 1.12, wsX: 1.15, maxX: 1.15 };

export type CompanyProfile = typeof schema.companyProfiles.$inferSelect;

export const getCompany = cache(async (orgId: string): Promise<CompanyProfile> => {
  const [p] = await db.select().from(schema.companyProfiles).where(eq(schema.companyProfiles.orgId, orgId));
  if (!p) throw new AppError("Company profile is missing.");
  return {
    ...p,
    invoice: { ...DEFAULT_INVOICE, ...p.invoice },
    payment: { ...DEFAULT_PAYMENT, ...p.payment },
    priceFormula: { ...DEFAULT_FORMULA, ...p.priceFormula },
  };
});

/** Period lock: no document may be saved or posted on or before the closed date. */
export async function assertPeriodOpen(ex: Executor, orgId: string, date: string) {
  const [p] = await ex
    .select({ closedTo: schema.companyProfiles.closedTo })
    .from(schema.companyProfiles)
    .where(eq(schema.companyProfiles.orgId, orgId));
  if (p?.closedTo && date <= p.closedTo) throw new AppError(`Transactions period are closed up to ${dmy(p.closedTo)}.`);
}
