"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "../actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="card card-pad space-y-4 p-8">
      <div>
        <h1 className="text-2xl font-bold">Forgot your password?</h1>
        <p className="mt-1 text-muted">Enter the email you sign in with and we&apos;ll send you a link to choose a new one.</p>
      </div>
      {state?.sent ? (
        <p className="msg-ok" role="status">If an account uses {state.email}, a reset link is on its way. It works once and expires in 60 minutes. Check your spam folder too.</p>
      ) : (
        <>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" className="input" defaultValue={state?.email} required autoFocus />
          </div>
          {state?.error && <p className="msg-error" role="alert">{state.error}</p>}
          <button className="btn btn-primary w-full py-2.5" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
        </>
      )}
      <p className="text-center text-sm text-muted"><Link href="/login" className="link">Back to log in</Link></p>
    </form>
  );
}
