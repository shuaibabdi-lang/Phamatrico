"use client";

import { useState } from "react";
import { FlashMessage, useAction } from "@/components/use-action";
import { saveCompany, type CompanyInput } from "../actions";

/** Scale so the longest side is at most 320 px (never upscale), on white, as PNG. */
function resizeLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 320 / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
      const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("That file is not an image."));
    img.src = URL.createObjectURL(file);
  });
}

export function CompanyForm({ initial }: { initial: CompanyInput }) {
  const [f, setF] = useState(initial);
  const { flash, setFlash, call, pending } = useAction();
  const set = (k: keyof CompanyInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const fields: [keyof CompanyInput, string, string?][] = [
    ["name", "Company name"], ["kraPin", "KRA PIN"], ["email", "Email", "email"], ["phone", "Phone"],
    ["pobox", "P.O. Box"], ["address", "Location / address"], ["web", "Website (optional)"],
  ];
  return (
    <form className="card card-pad grid max-w-4xl gap-6 md:grid-cols-[1fr_260px]" onSubmit={(e) => { e.preventDefault(); call(() => saveCompany(f)); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([k, label, type]) => (
          <div key={k} className={k === "name" || k === "address" ? "sm:col-span-2" : ""}>
            <label className="label">{label}</label>
            <input className="input" type={type ?? "text"} value={f[k]} onChange={set(k)} maxLength={k === "name" ? 80 : k === "kraPin" ? 20 : 200} />
          </div>
        ))}
        <div>
          <label className="label">Transactions closed up to</label>
          <input className="input" type="date" value={f.closedTo} onChange={set("closedTo")} />
          <p className="mt-1 text-xs text-muted">No document dated on or before this day can be saved or posted.</p>
        </div>
      </div>
      <div className="space-y-3">
        <label className="label">Logo</label>
        <div className="grid h-40 place-items-center rounded-lg border border-dashed border-line bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.logo || "/brand/phamatrico-logo-stacked.svg"} alt="Company logo" className="max-h-full max-w-full object-contain" />
        </div>
        <input type="file" accept="image/*" className="block w-full text-xs" onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            setF({ ...f, logo: await resizeLogo(file) });
            setFlash({ kind: "info", text: "Logo selected. Click Save company details to keep it." });
          } catch { setFlash({ kind: "error", text: "That file is not an image." }); }
        }} />
        <button type="button" className="btn btn-sm" onClick={() => { setF({ ...f, logo: "" }); setFlash({ kind: "info", text: "The default logo will be used when you save." }); }}>Use default logo</button>
        <p className="text-xs text-muted">PNG or JPG. It is resized to 320 px wide or tall.</p>
      </div>
      <div className="space-y-3 md:col-span-2">
        <FlashMessage flash={flash} />
        <button className="btn btn-primary" disabled={pending}>Save company details</button>
      </div>
    </form>
  );
}
