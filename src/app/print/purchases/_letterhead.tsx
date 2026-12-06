import type { CompanyProfile } from "@/lib/company";

/* Company block on the left, logo on the right, as on the legacy credit note / goods returned. */
export function Letterhead({ c }: { c: CompanyProfile }) {
  const lines = [
    [c.pobox && `P.O BOX: ${c.pobox}`, c.phone && `TEL: ${c.phone}`].filter(Boolean).join("   "),
    c.address && `LOCATION: ${c.address}`, c.email && `Email: ${c.email}`, c.kraPin && `PIN No: ${c.kraPin}`, c.web && `Web: ${c.web}`,
  ].filter(Boolean);
  return (
    <div className="mb-3 flex items-start justify-between gap-6 border-b border-black pb-3">
      <div>
        <div className="text-lg font-bold uppercase">{c.name}</div>
        {lines.map((l) => <div key={l as string}>{l}</div>)}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.logo || "/brand/phamatrico-symbol.svg"} alt="" className="max-h-24 max-w-40 object-contain" />
    </div>
  );
}
