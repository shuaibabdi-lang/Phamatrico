"use client";

import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { newPasswordLink, saveOrgPlan, setOrgStatus, setUserActive } from "../../actions";
import { CopyLink } from "../../copy-link";

const PLANS = ["Trial", "Basic", "Standard", "Premium", "Enterprise"];

export function OrgControls({ orgId, status, plan, notes, own }: { orgId: string; status: "ACTIVE" | "SUSPENDED"; plan: string; notes: string; own: boolean }) {
  const { pending, flash, call, confirm } = useAction();
  const [p, setP] = useState(plan);
  const [n, setN] = useState(notes);
  const [reason, setReason] = useState("");

  const suspend = async () => {
    if (!(await confirm(`Suspend this pharmacy? All of its users are signed out at once and cannot sign in until you reactivate it. Their data is kept.`, { title: "Suspend pharmacy", ok: "Suspend" }))) return;
    const r = await call(() => setOrgStatus(orgId, "SUSPENDED", reason));
    if (r.ok) setReason("");
  };

  return (
    <section className="card card-pad space-y-4">
      <h2 className="h2">Account</h2>
      <FlashMessage flash={flash} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); call(() => saveOrgPlan(orgId, p, n)); }}>
        <label className="label">Plan
          <select className="input mt-1" value={p} onChange={(e) => setP(e.target.value)}>{PLANS.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="label">Internal notes (only platform admins see these)
          <textarea className="input mt-1 h-20" maxLength={2000} value={n} onChange={(e) => setN(e.target.value)} />
        </label>
        <button className="btn btn-primary" disabled={pending}>Save plan and notes</button>
      </form>
      <div className="border-t border-line pt-4">
        {status === "ACTIVE" ? (
          own ? <p className="text-sm text-muted">This is the pharmacy your platform account belongs to, so it cannot be suspended here.</p> : (
            <div className="space-y-2">
              <label className="label">Reason for suspension
                <input className="input mt-1" placeholder="e.g. Subscription unpaid since 1 Nov" value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <button type="button" className="btn btn-danger" disabled={pending || !reason.trim()} onClick={suspend}>Suspend pharmacy</button>
            </div>
          )
        ) : (
          <button type="button" className="btn btn-teal" disabled={pending} onClick={() => call(() => setOrgStatus(orgId, "ACTIVE", ""))}>Reactivate pharmacy</button>
        )}
      </div>
    </section>
  );
}

export function UserToggle({ userId, active, email }: { userId: string; active: boolean; email: string }) {
  const { pending, flash, call, confirm } = useAction();
  const toggle = async () => {
    if (active && !(await confirm(`Disable ${email}? They are signed out immediately.`, { title: "Disable user", ok: "Disable" }))) return;
    await call(() => setUserActive(userId, !active));
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" className={`btn btn-sm ${active ? "btn-danger" : ""}`} disabled={pending} onClick={toggle}>{active ? "Disable" : "Enable"}</button>
      {flash?.kind === "error" && <span className="max-w-56 text-xs text-danger">{flash.text}</span>}
    </span>
  );
}

export function SetupLinkButton({ userId, email }: { userId: string; email: string }) {
  const { pending, flash, call } = useAction();
  const [link, setLink] = useState<{ link: string; emailed: boolean } | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" className="btn btn-sm" disabled={pending} title="Create a new one-time link to set a password"
        onClick={() => call(() => newPasswordLink(userId), (r) => r.data && setLink(r.data))}>Setup link</button>
      {flash?.kind === "error" && <span className="max-w-56 text-xs text-danger">{flash.text}</span>}
      {link && <span className="w-[28rem] max-w-[80vw] text-left"><CopyLink link={link.link} emailed={link.emailed} email={email} /></span>}
    </span>
  );
}
