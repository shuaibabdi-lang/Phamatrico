"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/errors";
import { StatusBadge } from "@/components/ui";
import { FlashMessage, useAction } from "@/components/use-action";

export type Col = { label: string; num?: boolean };
export type Row = { id: string; href?: string; status?: string; cells: string[] };

/** Selectable list: the first cell links to the document; drafts can be deleted in bulk. */
export function DocList({
  cols, rows, newHref, noun, deleteAction, actions, footer, empty = "No records to display",
}: {
  cols: Col[]; rows: Row[]; newHref?: string; noun: string;
  deleteAction?: (ids: string[]) => Promise<ActionResult<unknown>>; actions?: ReactNode; footer?: ReactNode; empty?: string;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const { pending, flash, setFlash, call, confirm } = useAction();
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const hasStatus = rows.some((r) => r.status);

  const del = async () => {
    if (!deleteAction) return;
    if (!sel.length) return setFlash({ kind: "error", text: `Select the ${noun} to delete first.` });
    if (!(await confirm(`Are you sure you want to delete ${sel.length} ${noun}? This action cannot be undone.`))) return;
    await call(() => deleteAction(sel), () => setSel([]));
  };

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2">
        {newHref && <Link href={newHref} className="btn btn-primary">+ New</Link>}
        {deleteAction && <button type="button" className="btn btn-danger" disabled={pending} onClick={del}>Delete</button>}
        {actions}
        <span className="ml-auto text-sm text-muted"><b className="text-ink">{rows.length}</b> displayed</span>
      </div>
      <FlashMessage flash={flash} />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                {deleteAction && (
                  <th className="w-8"><input type="checkbox" aria-label="Select all"
                    checked={rows.length > 0 && sel.length === rows.length}
                    onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
                )}
                {cols.map((c) => <th key={c.label} className={c.num ? "num" : ""}>{c.label}</th>)}
                {hasStatus && <th>Status</th>}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={cols.length + 2} className="py-10 text-center text-muted">{empty}</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className={sel.includes(r.id) ? "bg-primary/5" : ""}>
                  {deleteAction && <td><input type="checkbox" aria-label="Select row" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>}
                  {r.cells.map((c, i) => (
                    <td key={i} className={cols[i]?.num ? "num" : ""}>
                      {i === 0 && r.href ? <Link href={r.href} className="link font-mono">{c}</Link> : c}
                    </td>
                  ))}
                  {hasStatus && <td>{r.status && <StatusBadge status={r.status} />}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {footer && <div className="border-t border-line px-4 py-2 text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
