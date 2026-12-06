"use client";

import Link from "next/link";
import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { createPharmacy } from "../actions";
import { CopyLink } from "../copy-link";

const PLANS = ["Trial", "Basic", "Standard", "Premium", "Enterprise"];

export function NewPharmacyForm() {
  const { pending, flash, call } = useAction();
  const [done, setDone] = useState<{ orgId: string; link: string; emailed: boolean; email: string; orgName: string } | null>(null);
  const [f, setF] = useState({ orgName: "", adminName: "", email: "", plan: "Trial", catalogue: true });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  if (done) {
    return (
      <section className="card card-pad space-y-4">
        <p className="msg-ok">{done.orgName} is set up. Its administrator is {done.email}.</p>
        <CopyLink link={done.link} emailed={done.emailed} email={done.email} />
        <div className="flex gap-2">
          <Link href={`/platform/orgs/${done.orgId}`} className="btn btn-primary">Open pharmacy</Link>
          <button type="button" className="btn" onClick={() => { setDone(null); setF({ orgName: "", adminName: "", email: "", plan: "Trial", catalogue: true }); }}>Add another</button>
        </div>
      </section>
    );
  }

  return (
    <form
      className="card card-pad space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        call(() => createPharmacy(f), (r) => r.data && setDone({ ...r.data, email: f.email.trim().toLowerCase(), orgName: f.orgName.trim() }));
      }}
    >
      <FlashMessage flash={flash?.kind === "error" ? flash : null} />
      <label className="label">Pharmacy or company name
        <input className="input mt-1" maxLength={80} value={f.orgName} onChange={set("orgName")} required autoFocus />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Administrator&apos;s name
          <input className="input mt-1" value={f.adminName} onChange={set("adminName")} required />
        </label>
        <label className="label">Administrator&apos;s email (their sign-in name)
          <input className="input mt-1" type="email" value={f.email} onChange={set("email")} required />
        </label>
      </div>
      <label className="label">Plan
        <select className="input mt-1 block sm:w-48" value={f.plan} onChange={set("plan")}>{PLANS.map((p) => <option key={p}>{p}</option>)}</select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.catalogue} onChange={set("catalogue")} />
        Load the standard product catalogue (3,363 items)
      </label>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Setting up…" : "Create pharmacy"}</button>
    </form>
  );
}
