import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const posted = status === "POSTED";
  return <span className={`badge ${posted ? "badge-posted" : status === "CANCELLED" ? "badge-muted" : "badge-draft"}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${posted ? "bg-success" : status === "CANCELLED" ? "bg-muted" : "bg-danger"}`} />
    {posted ? "Posted" : status === "COUNTING" ? "Counting" : status === "CANCELLED" ? "Cancelled" : "Open"}
  </span>;
}

export function Empty({ children, cols }: { children: ReactNode; cols: number }) {
  return <tr><td colSpan={cols} className="py-10 text-center text-muted">{children}</td></tr>;
}

export function TableCard({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">{children}</div>
      {footer && <div className="border-t border-line px-4 py-2 text-sm text-muted">{footer}</div>}
    </div>
  );
}

/** Link-based pager that keeps the other search params. */
export function Pager({ page, size, total, params, path }: { page: number; size: number; total: number; params: Record<string, string | undefined>; path: string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...params, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `${path}?${q}`;
  };
  const from = total ? (page - 1) * size + 1 : 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{from}–{Math.min(page * size, total)} of {total.toLocaleString()}</span>
      <span className="flex gap-1">
        {page > 1 ? <Link className="btn btn-sm" href={href(page - 1)}>‹ Prev</Link> : <span className="btn btn-sm opacity-40">‹ Prev</span>}
        {page < pages ? <Link className="btn btn-sm" href={href(page + 1)}>Next ›</Link> : <span className="btn btn-sm opacity-40">Next ›</span>}
      </span>
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div className={className}><label className="label">{label}</label>{children}</div>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" | "neutral" }) {
  const color = tone === "good" ? "text-success" : tone === "bad" ? "text-danger" : "text-muted";
  return (
    <div className="card card-pad">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className={`mt-1 text-xs ${color}`}>{sub}</div>}
    </div>
  );
}
