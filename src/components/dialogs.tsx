"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/* ---------- Modal ---------- */

export function Modal({
  title, onClose, children, wide, footer,
}: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean | "xl"; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const width = wide === "xl" ? "max-w-6xl" : wide ? "max-w-3xl" : "max-w-md";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={`card w-full ${width} shadow-xl`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="h2">{title}</h2>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close">✕</button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- confirm() and verify() as promises ---------- */

export type Credentials = { username: string; password: string };
type ConfirmReq = { kind: "confirm"; title: string; message: string; ok: string; resolve: (v: boolean) => void };
type VerifyReq = { kind: "verify"; label: string; error?: string; resolve: (v: Credentials | null) => void };
type Ctx = {
  confirm: (message: string, opts?: { title?: string; ok?: string }) => Promise<boolean>;
  verify: (label: string, error?: string) => Promise<Credentials | null>;
};

const DialogCtx = createContext<Ctx | null>(null);
export const useDialogs = () => {
  const c = useContext(DialogCtx);
  if (!c) throw new Error("useDialogs outside DialogProvider");
  return c;
};

export function DialogProvider({ children, username }: { children: ReactNode; username: string }) {
  const [req, setReq] = useState<ConfirmReq | VerifyReq | null>(null);
  const confirm = useCallback<Ctx["confirm"]>(
    (message, opts) => new Promise((resolve) =>
      setReq({ kind: "confirm", message, title: opts?.title ?? "Delete Transaction", ok: opts?.ok ?? "Confirm", resolve })),
    [],
  );
  const verify = useCallback<Ctx["verify"]>(
    (label, error) => new Promise((resolve) => setReq({ kind: "verify", label, error, resolve })),
    [],
  );
  return (
    <DialogCtx.Provider value={{ confirm, verify }}>
      {children}
      {req?.kind === "confirm" && (
        <Modal
          title={req.title}
          onClose={() => { req.resolve(false); setReq(null); }}
          footer={<>
            <button className="btn" autoFocus onClick={() => { req.resolve(false); setReq(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={() => { req.resolve(true); setReq(null); }}>{req.ok}</button>
          </>}
        >
          <p>{req.message}</p>
        </Modal>
      )}
      {req?.kind === "verify" && <VerifyForm req={req} username={username} done={() => setReq(null)} />}
    </DialogCtx.Provider>
  );
}

function VerifyForm({ req, username, done }: { req: VerifyReq; username: string; done: () => void }) {
  const [u, setU] = useState(username);
  const [p, setP] = useState("");
  const pwRef = useRef<HTMLInputElement>(null);
  useEffect(() => { pwRef.current?.focus(); pwRef.current?.select(); }, []);
  const close = () => { req.resolve(null); done(); };
  return (
    <Modal title="Verification" onClose={close}>
      <form
        className="space-y-3"
        onSubmit={(e) => { e.preventDefault(); req.resolve({ username: u, password: p }); done(); }}
      >
        <p className="text-sm text-muted">Enter your username and password to {req.label}.</p>
        <div>
          <label className="label">UserName</label>
          <input className="input" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" />
        </div>
        <div>
          <label className="label">Password</label>
          <input ref={pwRef} type="password" className="input" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" />
        </div>
        {req.error && <p className="msg-error">{req.error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn" onClick={close}>Close</button>
          <button className="btn btn-primary">Verify</button>
        </div>
      </form>
    </Modal>
  );
}
