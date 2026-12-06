"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/errors";
import { useDialogs, type Credentials } from "./dialogs";

export type Flash = { kind: "ok" | "error" | "info"; text: string } | null;

/**
 * Runs server actions with a pending flag and a flash message, refreshing server data afterwards.
 * `post` asks for username and password first and re-asks while the credentials are wrong.
 */
export function useAction() {
  const router = useRouter();
  const { verify, confirm } = useDialogs();
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState<Flash>(null);

  const call = useCallback(
    <T,>(fn: () => Promise<ActionResult<T>>, after?: (r: ActionResult<T> & { ok: true }) => void) =>
      new Promise<ActionResult<T>>((resolve) => {
        start(async () => {
          const r = await fn();
          if (r.ok) {
            setFlash(r.message ? { kind: "ok", text: r.message } : null);
            after?.(r);
            router.refresh();
          } else setFlash({ kind: "error", text: r.error });
          resolve(r);
        });
      }),
    [router],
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

  return { pending, flash, setFlash, call, post, confirm };
}

export function FlashMessage({ flash }: { flash: Flash }) {
  if (!flash) return null;
  const cls = flash.kind === "ok" ? "msg-ok" : flash.kind === "error" ? "msg-error" : "msg-info";
  return <p className={cls} role={flash.kind === "error" ? "alert" : "status"}>{flash.text}</p>;
}
