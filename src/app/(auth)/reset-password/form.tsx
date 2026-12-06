"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword } from "../actions";

export function ResetForm({ token, welcome }: { token: string; welcome?: boolean }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="card card-pad space-y-4 p-8">
      <input type="hidden" name="token" value={token} />
      <div>
        <h1 className="text-2xl font-bold">{welcome ? "Welcome to Phamatrico" : "Choose a new password"}</h1>
        <p className="mt-1 text-muted">{welcome ? "Set the password you will use to sign in. At least 8 characters." : "At least 8 characters. You'll be signed out on every device."}</p>
      </div>
      <div>
        <label className="label" htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} className="input" required autoFocus />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} className="input" required />
      </div>
      {state?.error && (
        <p className="msg-error" role="alert">{state.error} {state.error.includes("expired") && <Link href="/forgot-password" className="underline">Ask for a new link</Link>}</p>
      )}
      <button className="btn btn-primary w-full py-2.5" disabled={pending}>{pending ? "Saving…" : welcome ? "Set password" : "Save new password"}</button>
    </form>
  );
}
