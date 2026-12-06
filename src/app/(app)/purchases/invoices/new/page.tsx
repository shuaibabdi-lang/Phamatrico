import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { today } from "@/lib/format";
import { SupplierInvoiceEditor } from "../editor";

export const metadata: Metadata = { title: "New Supplier Invoice" };

export default async function NewSupplierInvoice() {
  await requirePage("p-supplier-invoices");
  return (
    <SupplierInvoiceEditor
      doc={{ date: today(), supplierId: "", supplierName: "", payDue: "", supplierDate: "", orderNo: "", reference: "", grn: "", purchaseCode: "PURCHASE-LOCAL", cuNo: "", comments: "", currency: "Kshs", exchRate: "" }}
      lines={[]}
    />
  );
}
