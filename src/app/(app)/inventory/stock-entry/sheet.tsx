"use client";

import { useMemo, useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { ItemPicker } from "@/components/pickers";
import { expiryText, round4, wp } from "@/lib/format";
import { addFoundBatchAction, fillUncountedAction, saveCountsAction } from "../actions";
import type { TakeData } from "../_ui/take-data";

type Entry = { w: string; p: string };
const split = (pcs: number | null, pack: number): Entry => {
  if (pcs == null) return { w: "", p: "" };
  if (pack <= 1) return { w: String(pcs), p: "" };
  const w = Math.floor(pcs / pack + 1e-9);
  return { w: String(w), p: String(round4(pcs - w * pack)) };
};

export function CountSheet({ data }: { data: TakeData }) {
  const { call, confirm, pending, flash } = useAction();
  const [q, setQ] = useState("");
  const [showSystem, setShowSystem] = useState(false);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [edits, setEdits] = useState<Record<string, Entry>>({});
  const [found, setFound] = useState<{ itemId: string; label: string; batch: string; expiry: string; w: string; p: string; pack: number } | null>(null);

  const view = useMemo(() => data.lines.filter((l) =>
    (!onlyOpen || l.countedQty == null) && (!q || `${l.code} ${l.name} ${l.batch}`.toLowerCase().includes(q.toLowerCase()))), [data.lines, q, onlyOpen]);
  const value = (id: string, qty: number | null, pack: number) => edits[id] ?? split(qty, pack);
  const dirty = Object.keys(edits).length;

  const save = () => {
    const counts = Object.entries(edits).map(([lineId, e]) => {
      const pack = data.lines.find((l) => l.id === lineId)!.packSize;
      const blank = e.w.trim() === "" && e.p.trim() === "";
      return { lineId, counted: blank ? null : round4(Number(e.w || 0) * pack + Number(e.p || 0)) };
    });
    call(() => saveCountsAction(data.take.id, counts), () => setEdits({}));
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-semibold">{data.take.no}</span>
        <input className="input max-w-xs" placeholder="Search item or batch" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> Only uncounted</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showSystem} onChange={(e) => setShowSystem(e.target.checked)} /> Show system quantity</label>
        <span className="flex-1" />
        <button className="btn" onClick={() => setFound({ itemId: "", label: "", batch: "", expiry: "", w: "", p: "", pack: 1 })}>+ Found batch</button>
        <button className="btn" disabled={pending} onClick={async () => {
          if (await confirm("Set every uncounted line to its system quantity? Use this only when the remaining lines were checked and match.", { title: "Fill uncounted", ok: "Fill" })) call(() => fillUncountedAction(data.take.id));
        }}>Fill uncounted</button>
        <button className="btn btn-primary" disabled={pending || !dirty} onClick={save}>{pending ? "Saving…" : `Save counts${dirty ? ` (${dirty})` : ""}`}</button>
      </div>
      <div className="mb-3"><FlashMessage flash={flash} /></div>
      {found && (
        <div className="card card-pad mb-4">
          <h3 className="h2 mb-3">Batch found on the shelf but not in the system</h3>
          <div className="grid gap-3 md:grid-cols-6">
            <div className="md:col-span-2"><label className="label">Item</label>
              {found.itemId ? <div className="input truncate">{found.label}</div> : <ItemPicker onPick={(h) => setFound({ ...found, itemId: h.id, label: `${h.code} ${h.name}`, pack: h.packSize })} />}</div>
            <div><label className="label">Batch</label><input className="input uppercase" value={found.batch} onChange={(e) => setFound({ ...found, batch: e.target.value })} /></div>
            <div><label className="label">Expiry (mm/yyyy)</label><input className="input" value={found.expiry} onChange={(e) => setFound({ ...found, expiry: e.target.value })} /></div>
            <div><label className="label">W (pack {found.pack})</label><input type="number" min={0} className="input" value={found.w} onChange={(e) => setFound({ ...found, w: e.target.value })} /></div>
            <div><label className="label">P</label><input type="number" min={0} className="input" value={found.p} onChange={(e) => setFound({ ...found, p: e.target.value })} /></div>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary" disabled={pending} onClick={() => call(() => addFoundBatchAction(data.take.id, {
              itemId: found.itemId, batch: found.batch, expiry: found.expiry, counted: Number(found.w || 0) * found.pack + Number(found.p || 0),
            }), () => setFound(null))}>Add to count sheet</button>
            <button className="btn" onClick={() => setFound(null)}>Cancel</button>
          </div>
        </div>
      )}
      <div className="card overflow-hidden"><div className="max-h-[65vh] overflow-auto">
        <table className="tbl">
          <thead><tr><th>ItemCode</th><th>Item Name</th><th>Batch</th><th>Expiry</th><th className="num">Pack</th>{showSystem && <th className="num">System</th>}<th>Counted W</th><th>Counted P</th><th>Status</th></tr></thead>
          <tbody>
            {view.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-muted">No lines to show.</td></tr>}
            {view.map((l) => {
              const v = value(l.id, l.countedQty, l.packSize);
              const set = (k: "w" | "p") => (e: React.ChangeEvent<HTMLInputElement>) => setEdits({ ...edits, [l.id]: { ...v, [k]: e.target.value } });
              return (
                <tr key={l.id} className={edits[l.id] ? "bg-warn/5" : ""}>
                  <td className="font-mono">{l.code}</td><td>{l.name}</td><td>{l.batch || "(no batch)"}</td><td>{expiryText(l.expiry)}</td>
                  <td className="num">{l.packSize}</td>
                  {showSystem && <td className="num">{wp(l.systemQty, l.packSize)}</td>}
                  <td><input type="number" min={0} className="input input-sm w-24" value={v.w} onChange={set("w")} aria-label={`Whole packs of ${l.code}`} /></td>
                  <td><input type="number" min={0} className="input input-sm w-24" value={v.p} onChange={set("p")} disabled={l.packSize <= 1} aria-label={`Pieces of ${l.code}`} /></td>
                  <td>{edits[l.id] ? <span className="text-xs text-warn">Not saved</span> : l.countedQty == null ? <span className="text-xs text-muted">Not counted</span> : <span className="text-xs text-success">Counted</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div></div>
      <p className="mt-2 text-xs text-muted">Clearing both boxes of a line and saving marks it as not counted again.</p>
    </>
  );
}
