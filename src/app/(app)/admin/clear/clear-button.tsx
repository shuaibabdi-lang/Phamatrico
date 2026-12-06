"use client";

import { FlashMessage, useAction } from "@/components/use-action";
import { clearPosted } from "./actions";

export function ClearButton({ total, summary }: { total: number; summary: string }) {
  const { flash, post, confirm, pending } = useAction();
  if (!total) return <p className="text-muted">No posted records to clear.</p>;
  return (
    <div className="space-y-3">
      <FlashMessage flash={flash} />
      <button
        className="btn btn-danger" disabled={pending}
        onClick={async () => {
          const ok = await confirm(
            `Remove ${total} posted records (${summary}). Drafts, items, suppliers, customers, company details and users are kept. A backup file downloads. This cannot be undone in the app.`,
            { title: "Clear Posted Records", ok: "Continue" },
          );
          if (!ok) return;
          await post("clear posted records", clearPosted, (r) => {
            const url = URL.createObjectURL(new Blob([r.data as string], { type: "application/json" }));
            Object.assign(document.createElement("a"), { href: url, download: "phamatrico-backup-before-posted-clear.json" }).click();
            URL.revokeObjectURL(url);
          });
        }}
      >
        Clear posted records
      </button>
    </div>
  );
}
