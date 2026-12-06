"use client";

import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { money } from "@/lib/format";
import { saveReps } from "../actions";

type Rep = { id?: string; name: string; target: number; month: number };

export function RepsForm({ initial }: { initial: Rep[] }) {
  const [reps, setReps] = useState(initial);
  const [name, setName] = useState("");
  const { flash, setFlash, call, confirm, pending } = useAction();
  const upd = (i: number, patch: Partial<Rep>) => setReps(reps.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="max-w-4xl space-y-4">
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return setFlash({ kind: "error", text: "Enter the representative name." });
        if (reps.some((r) => r.name.trim().toLowerCase() === n.toLowerCase())) return setFlash({ kind: "error", text: "That name is already in the list." });
        setReps([...reps, { name: n, target: 0, month: 0 }]);
        setName("");
        setFlash({ kind: "info", text: "Added. Click Save representatives to keep it." });
      }}>
        <input className="input max-w-xs" placeholder="Representative name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn">Add</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Name</th><th className="num">Monthly target (KSh)</th><th className="num">Sales this month (KSh)</th><th className="num">% of target</th><th /></tr></thead>
          <tbody>
            {reps.map((r, i) => (
              <tr key={r.id ?? `new-${i}`}>
                <td><input className="input input-sm" maxLength={40} value={r.name} onChange={(e) => upd(i, { name: e.target.value })} /></td>
                <td className="num"><input type="number" step={1000} min={0} className="input input-sm w-36 text-right" value={r.target} onChange={(e) => upd(i, { target: Number(e.target.value) })} /></td>
                <td className="num">{money(r.month)}</td>
                <td className="num">{r.target > 0 ? Math.round((r.month / r.target) * 100) + "%" : "—"}</td>
                <td className="text-right">
                  <button type="button" className="btn btn-sm btn-danger" onClick={async () => {
                    if (!(await confirm(`Remove ${r.name} from the list? Past invoices keep their rep name.`, { title: "Remove Representative", ok: "Remove" }))) return;
                    setReps(reps.filter((_, j) => j !== i));
                    setFlash({ kind: "info", text: "Removed. Click Save representatives to keep the change." });
                  }}>Remove</button>
                </td>
              </tr>
            ))}
            {!reps.length && <tr><td colSpan={5} className="py-8 text-center text-muted">No sales representatives yet. Add one above.</td></tr>}
          </tbody>
        </table>
      </div>
      <FlashMessage flash={flash} />
      <button className="btn btn-primary" disabled={pending} onClick={() => call(() => saveReps(reps.map(({ id, name, target }) => ({ id, name, target }))))}>Save representatives</button>
    </div>
  );
}
