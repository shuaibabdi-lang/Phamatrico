"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { logout, setTheme } from "@/app/(auth)/actions";
import { changePassword } from "@/app/(app)/account-actions";
import { Modal } from "./dialogs";

export type NavGroup = { group: string; items: { key: string; label: string; href: string }[] };

const ICONS: Record<string, string> = {
  "Phamatrico Analysis": "◔", "Stock & Inventory": "▲", Sales: "◉", "Supplier Purchase": "▬",
  "Cashbook Manager": "▣", "General Ledger Mgr": "▦", "Admin Mgr": "⚙",
};

function activeHref(path: string, groups: NavGroup[]) {
  let best = "";
  for (const g of groups) for (const i of g.items) {
    if ((path === i.href || path.startsWith(i.href + "/")) && i.href.length > best.length) best = i.href;
  }
  return best;
}

export function Shell({
  nav, setups, user, company, theme, children,
}: {
  nav: NavGroup[]; setups: NavGroup["items"]; user: { display: string; email: string; role: string; platform?: boolean };
  company: string; theme: "light" | "dark"; children: React.ReactNode;
}) {
  const path = usePathname();
  const current = activeHref(path, [...nav, { group: "Setups", items: setups }]);
  const [open, setOpen] = useState<string | null>(() => nav.find((g) => g.items.some((i) => i.href === current))?.group ?? nav[0]?.group ?? null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const crumb = [...nav, { group: "Setups", items: setups }].flatMap((g) => g.items.map((i) => ({ ...i, group: g.group }))).find((i) => i.href === current);

  // Close the mobile menu after navigating (state adjusted during render, not in an effect).
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setMobile(false); }

  const side = (
    <nav className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-3 px-4 py-4">
        <Image src="/brand/phamatrico-symbol.svg" alt="" width={36} height={36} className="h-9 w-9" />
        {!collapsed && (
          <span className="leading-tight">
            <b className="block text-base text-white">Phamatrico</b>
            <small className="text-[11px] text-side-ink">Cloud Pharmacy</small>
          </span>
        )}
      </Link>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {nav.map((g) => {
          const isOpen = open === g.group && !collapsed;
          return (
            <div key={g.group}>
              <button
                type="button"
                onClick={() => { setCollapsed(false); setOpen(isOpen ? null : g.group); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold transition hover:bg-white/5 ${isOpen ? "text-white" : "text-side-ink"}`}
                title={g.group}
              >
                <span className="w-4 text-center text-mint">{ICONS[g.group] ?? "•"}</span>
                {!collapsed && <><span className="flex-1">{g.group}</span><span className={`text-xs transition ${isOpen ? "rotate-90" : ""}`}>›</span></>}
              </button>
              {isOpen && (
                <div className="mb-2 ml-5 space-y-0.5 border-l border-white/10 pl-3">
                  {g.items.map((i) => (
                    <Link
                      key={i.key}
                      href={i.href}
                      className={`block rounded-md px-3 py-1.5 text-[13px] transition ${i.href === current ? "bg-primary-fill font-semibold text-primary-fill-ink" : "text-side-ink hover:bg-white/5 hover:text-white"}`}
                    >
                      {i.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={`no-print sticky top-0 hidden h-screen shrink-0 bg-side transition-all lg:block ${collapsed ? "w-16" : "w-64"}`}>{side}</aside>
      {mobile && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobile(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <aside className="absolute inset-y-0 left-0 w-64 bg-side" onClick={(e) => e.stopPropagation()}>{side}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
          <button type="button" className="btn btn-ghost btn-sm text-lg" aria-label="Toggle menu"
            onClick={() => (window.innerWidth < 1024 ? setMobile(true) : setCollapsed(!collapsed))}>☰</button>
          {setups.length > 0 && <SetupsMenu items={setups} />}
          <h2 className="min-w-0 flex-1 truncate text-sm font-bold uppercase tracking-wide text-muted">{company}</h2>
          <ThemeToggle theme={theme} />
          <UserMenu user={user} />
        </header>
        <div className="no-print border-b border-line bg-surface px-6 py-2 text-xs text-muted">
          Home{crumb && <> / {crumb.group} / <span className="font-semibold text-ink">{crumb.label}</span></>}
        </div>
        <main className="flex-1 p-4 md:p-6">{children}</main>
        <footer className="no-print border-t border-line px-6 py-3 text-xs text-muted">
          All rights reserved © {new Date().getFullYear()} <b>Phamatrico</b> · Cloud Pharmacy Management
        </footer>
      </div>
    </div>
  );
}

function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, close]);
}

function SetupsMenu({ items }: { items: NavGroup["items"] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button type="button" className="btn btn-sm" onClick={() => setOpen(!open)}>Setups ▾</button>
      {open && (
        <div className="card absolute left-0 top-10 z-40 w-56 py-1 shadow-lg">
          {items.map((i) => (
            <Link key={i.key} href={i.href} onClick={() => setOpen(false)} className="block px-4 py-2 text-sm hover:bg-surface-2">{i.label}</Link>
          ))}
        </div>
      )}
    </div>
  );
}

function ThemeToggle({ theme }: { theme: "light" | "dark" }) {
  const [t, setT] = useState(theme);
  const [, start] = useTransition();
  const flip = () => {
    const next = t === "dark" ? "light" : "dark";
    setT(next);
    document.documentElement.dataset.theme = next;
    start(() => setTheme(next));
  };
  return (
    <button type="button" onClick={flip} className="btn btn-sm hidden sm:inline-flex" aria-label={t === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
      {t === "dark" ? "☀ Light" : "☾ Dark"}
    </button>
  );
}

function UserMenu({ user }: { user: { display: string; email: string; role: string; platform?: boolean } }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button type="button" className="btn btn-sm" onClick={() => setOpen(!open)}>
        <span className="grid h-6 w-6 place-items-center rounded-full bg-primary-fill text-[11px] font-bold text-primary-fill-ink">{user.display.slice(0, 1)}</span>
        <span className="hidden max-w-40 truncate sm:inline">{user.display}</span> ▾
      </button>
      {open && (
        <div className="card absolute right-0 top-10 z-40 w-64 py-1 shadow-lg">
          <div className="border-b border-line px-4 py-2 text-xs text-muted">
            <div className="truncate font-semibold text-ink">{user.email}</div>
            {user.role}
          </div>
          {user.platform && <a href="/platform" className="block px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-2">Platform admin console</a>}
          <button type="button" className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-2" onClick={() => { setOpen(false); setPw(true); }}>Change password</button>
          <form action={logout}><button className="block w-full px-4 py-2 text-left text-sm text-danger hover:bg-surface-2">Log out</button></form>
        </div>
      )}
      {pw && <ChangePassword onClose={() => setPw(false)} />}
    </div>
  );
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title="Change password" onClose={onClose}>
      <form
        className="space-y-3"
        action={(fd) => start(async () => {
          const r = await changePassword(String(fd.get("current")), String(fd.get("next")), String(fd.get("confirm")));
          setMsg(r.ok ? { ok: true, text: r.message! } : { ok: false, text: r.error });
        })}
      >
        {(["current", "next", "confirm"] as const).map((n) => (
          <div key={n}>
            <label className="label">{n === "current" ? "Current password" : n === "next" ? "New password" : "Confirm new password"}</label>
            <input name={n} type="password" className="input" disabled={msg?.ok} />
          </div>
        ))}
        {msg && <p className={msg.ok ? "msg-ok" : "msg-error"}>{msg.text}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn" onClick={onClose}>{msg?.ok ? "Close" : "Cancel"}</button>
          {!msg?.ok && <button className="btn btn-primary" disabled={pending}>Save</button>}
        </div>
      </form>
    </Modal>
  );
}
