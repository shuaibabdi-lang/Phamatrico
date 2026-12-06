"use client";

import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { money } from "@/lib/format";
import { blockItems, deleteItems } from "../actions";
import { ItemForm, type ItemRow } from "../_ui/item-form";

const Tick = ({ on }: { on: boolean }) => <input type="checkbox" checked={on} readOnly disabled className="h-4 w-4" />;

export function ItemsManager({ rows, summary, pager }: { rows: ItemRow[]; summary: React.ReactNode; pager: React.ReactNode }) {
  const { call, confirm, pending, flash, setFlash } = useAction();
  const [sel, setSel] = useState<string[]>([]);
  const [form, setForm] = useState<{ item?: ItemRow } | null>(null);
  const [menu, setMenu] = useState(false);
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const allOn = rows.length > 0 && rows.every((r) => sel.includes(r.id));

  const edit = () => {
    if (sel.length !== 1) return setFlash({ kind: "error", text: "Select one item to edit." });
    setForm({ item: rows.find((r) => r.id === sel[0]) });
  };
  const block = (b: boolean) => { setMenu(false); call(() => blockItems(sel, b), () => setSel([])); };
  const del = async () => {
    if (!sel.length) return setFlash({ kind: "error", text: "Select the items to delete first." });
    if (await confirm(`Are you sure you want to delete ${sel.length} item(s)? This action cannot be undone.`, { title: "Delete items" })) {
      call(() => deleteItems(sel), () => setSel([]));
    }
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => setForm({})}>+ New</button>
        <button className="btn" onClick={edit}>Edit</button>
        <div className="relative">
          <button className="btn" onClick={() => setMenu(!menu)}>Action ▾</button>
          {menu && (
            <div className="card absolute left-0 top-10 z-20 w-48 py-1 shadow-lg">
              <button className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-2" onClick={() => block(true)}>Block selected</button>
              <button className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-2" onClick={() => block(false)}>Unblock selected</button>
            </div>
          )}
        </div>
        <button className="btn btn-danger" onClick={del} disabled={pending}>Delete</button>
        <span className="ml-auto text-sm text-muted">{summary}</span>
      </div>
      <div className="mb-3"><FlashMessage flash={flash} /></div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : rows.map((r) => r.id))} aria-label="Select all on page" /></th>
                <th>Code</th><th>Name</th><th className="num">Unit</th><th>SubGroup</th><th>Tax</th><th className="num">Price</th><th className="num">Cost</th>
                <th>Inclusive</th><th>Physical</th><th>Controlled</th><th>Blocked</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={12} className="py-10 text-center text-muted">No items match your search.</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className={`cursor-pointer ${sel.includes(r.id) ? "bg-primary/5" : ""}`}
                  onClick={() => setSel(sel.length === 1 && sel[0] === r.id ? [] : [r.id])}>
                  <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td><button className="link font-mono" onClick={(e) => { e.stopPropagation(); setForm({ item: r }); }}>{r.code}</button></td>
                  <td>{r.description}</td><td className="num">{r.packSize}</td><td>{r.subgroup}</td><td>{r.taxCode}</td>
                  <td className="num">{money(r.retailPrice)}</td><td className="num">{money(r.lastCost * r.packSize)}</td>
                  <td><Tick on={r.inclusive} /></td><td><Tick on={r.physical} /></td><td><Tick on={r.controlled} /></td><td><Tick on={r.blocked} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 py-2 text-sm text-muted">{pager}</div>
      </div>
      {form && <ItemForm item={form.item} onClose={() => setForm(null)} />}
    </>
  );
}
