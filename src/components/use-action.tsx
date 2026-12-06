"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/errors";
import { useDialogs, type Credentials } from "./dialogs";

export type Flash = { kind: "ok" | "error" | "info"; text: string } | null;

/* Saving a new document navigates from /new to /[id]. React commits that navigation only after the post that follows
   has finished, so the editor that shows the post's result unmounts at once. A message set just before unmounting is
   handed to the instance that mounts in the same commit (the editor on the new route) instead of being lost. */
let carried: Flash = null;

/**
 * Runs server actions with a pending flag and a flash message, refreshing server data afterwards.
 * `post` asks for username and password first and re-asks while the credentials are wrong.
 */
export function useAction() {
  const router = useRouter();
  const { verify, confirm } = useDialogs();
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState<Flash>(null);
  const last = useRef<{ f: Flash; at: number }>({ f: null, at: 0 });
  const show = useCallback((f: Flash) => { last.current.f = f; last.current.at = Date.now(); setFlash(f); }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- adopts a message from the editor that just unmounted
    if (carried) { setFlash(carried); carried = null; }
    const mine = last.current;
    return () => {
      if (mine.f && Date.now() - mine.at < 2000) { carried = mine.f; setTimeout(() => { carried = null; }, 0); }
    };
  }, []);

  const call = useCallback(
    <T,>(fn: () => Promise<ActionResult<T>>, after?: (r: ActionResult<T> & { ok: true }) => void) =>
      new Promise<ActionResult<T>>((resolve) => {
        start(async () => {
          const r = await fn();
          if (r.ok) {
            show(r.message ? { kind: "ok", text: r.message } : null);
            after?.(r);
            router.refresh();
          } else show({ kind: "error", text: r.error });
          resolve(r);
        });
      }),
    [router, show],
  );

  const post = useCallback(
    async <T,>(label: string, fn: (cred: Credentials) => Promise<ActionResult<T>>, after?: (r: ActionResult<T> & { ok: true }) => void) => {
      let error: string | undefined;
      for (;;) {
        const cred = await verify(label, error);
        if (!cred) return null;
        const r = await call(() => fn(cred), after);
        if (!r.ok && r.field === "verify") { error = r.error; setFlash(null); continue; }
        return r;
      }
    },
    [verify, call],
  );

  return { pending, flash, setFlash: show, call, post, confirm };
}

export function FlashMessage({ flash }: { flash: Flash }) {
  if (!flash) return null;
  const cls = flash.kind === "ok" ? "msg-ok" : flash.kind === "error" ? "msg-error" : "msg-info";
  return <p className={cls} role={flash.kind === "error" ? "alert" : "status"}>{flash.text}</p>;
}
