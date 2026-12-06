import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { dmy, money, nowStamp, today } from "@/lib/format";
import { priceListRows } from "@/lib/inventory-reports";

export const metadata: Metadata = { title: "Price List" };

export default async function PrintPriceList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("inv-reports");
  const sp = await searchParams;
  const one = (k: string) => String((Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "");
  const wholesale = one("price") === "wholesale";
  const [c, rows] = await Promise.all([getCompany(user.orgId), priceListRows(user.orgId, one("status") || "active", one("q").trim())]);
  return (
    <div>
      <div className="mb-3 border-b border-black pb-2 text-center">
        <div className="text-lg font-bold uppercase">{c.name}</div>
        {[c.pobox && `P.O BOX: ${c.pobox}`, c.phone && `TEL: ${c.phone}`, c.address].filter(Boolean).join("   ")}
      </div>
      <h1 className="text-center text-base font-bold tracking-widest">{wholesale ? "WHOLESALE PRICE LIST" : "MINIMUM PRICE LIST"}</h1>
      <div className="mb-3 flex justify-between text-[11px]"><span>As at {dmy(today())}</span><span>Printed by {user.display} · {nowStamp()}</span></div>
      <table className="w-full border-collapse">
        <thead><tr className="border-y border-black text-left">
          <th className="py-1">ItemCode</th><th>Item Name</th><th className="text-right">PkSz</th>
          <th className="text-right">{wholesale ? "Wholesale Price" : "Minimum Price"}</th><th className="pl-3">VAT</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-neutral-300">
              <td className="py-0.5 font-mono">{r.code}</td><td>{r.name}</td><td className="text-right">{r.pack}</td>
              <td className="text-right">{money(wholesale ? r.wsale : r.min)}</td><td className="pl-3">{r.tax}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 text-[11px]">{rows.length} item(s)</div>
    </div>
  );
}
