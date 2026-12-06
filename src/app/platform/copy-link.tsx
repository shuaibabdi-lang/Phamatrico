"use client";

import { useState } from "react";

/** A one-time link shown to the platform admin, with Copy and WhatsApp share buttons. */
export function CopyLink({ link, emailed, email }: { link: string; emailed: boolean; email?: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Your Phamatrico account is ready. Open this link to set your password (it works once and expires in 7 days): ${link}`;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
      <p className="text-sm">{emailed ? `Emailed to ${email ?? "the user"}. You can also send it yourself:` : "Email is not set up, so send this link to the user yourself:"}</p>
      <div className="flex gap-2">
        <input className="input input-sm font-mono" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Setup link" />
        <button type="button" className="btn btn-sm" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button>
        <a className="btn btn-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      <p className="text-xs text-muted">Works once and expires in 7 days. Anyone with the link can set the password, so send it only to the account owner.</p>
    </div>
  );
}
