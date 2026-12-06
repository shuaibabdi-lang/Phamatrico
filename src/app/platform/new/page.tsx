import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { NewPharmacyForm } from "./form";

export const metadata: Metadata = { title: "Add pharmacy" };

export default function NewPharmacy() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/platform" className="link text-sm">← All pharmacies</Link>
      <PageHeader title="Add a pharmacy" subtitle="Creates the pharmacy with its default roles, cashbook and walk-in customer, and its administrator account. The administrator sets their own password through a one-time link." />
      <NewPharmacyForm />
    </div>
  );
}
