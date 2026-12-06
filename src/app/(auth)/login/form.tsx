"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { login } from "../actions";

export function LoginForm({ reset }: { reset?: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="card card-pad space-y-4 p-8">
      <div>
        <h1 className="text-2xl font-bold">Welcome back</h1>
        <p className="mt-1 text-muted">Log in to your account.</p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" className="input" defaultValue={state?.email} required autoFocus />
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">Password</label>
          <Link href="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>
        </div>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" className="input pr-16" required />
          <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-2 text-xs font-semibold text-primary">
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {reset && !state?.error && <p className="msg-ok" role="status">Password changed. Log in with your new password.</p>}
      {state?.error && <p className="msg-error" role="alert">{state.error}</p>}
      <button className="btn btn-primary w-full py-2.5" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
      <p className="text-center text-sm text-muted">
        Accounts are set up by Phamatrico. To get your pharmacy onboarded, contact the Phamatrico team.
      </p>
    </form>
  );
}
