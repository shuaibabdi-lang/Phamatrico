import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { docTotals, dmyDash, expiryText, lineMath, money, nowStamp, num } from "@/lib/format";
import { Letterhead } from "../../_letterhead";

export const metadata: Metadata = { title: "Goods Returned" };

export default async function PrintReturn({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("p-goods-returned");
  const { id } = await params;
  const P = schema.purchaseDocs, L = schema.purchaseDocLines;
  const [d] = await db.select().from(P).where(and(eq(P.orgId, user.orgId), eq(P.id, id), eq(P.kind, "GOODS_RET")));
  if (!d) notFound();
  const lines = await db.select().from(L).where(eq(L.docId, id)).orderBy(asc(L.lineNo));
  const [s] = d.supplierId ? await db.select().from(schema.suppliers).where(eq(schema.suppliers.id, d.supplierId)) : [];
  const c = await getCompany(user.orgId);
  const t = docTotals(lines);
  return (
    <div>
      <Letterhead c={c} />
      <h1 className="mb-3 text-center text-base font-bold tracking-widest">GOODS RETURNED</h1>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <div className="border border-black p-2">
          <div><b>A/C:</b> {s?.code}</div><div><b>SUPPLIER:</b> {d.supplierName}</div>
          {s?.town && <div><b>LOCATION:</b> {s.town}</div>}{s?.phone && <div><b>PHONE:</b> {s.phone}</div>}{s?.pin && <div><b>PIN:</b> {s.pin}</div>}
        </div>
        <div className="border border-black p-2">
          <div><b>GR NO:</b> {d.no}</div><div><b>REFERENCE:</b> {d.reference}</div><div><b>DATE:</b> {dmyDash(d.date)}</div>
          {d.status !== "POSTED" && <div className="font-bold text-red-700">DRAFT – NOT POSTED</div>}
        </div>
      </div>
      <table className="w-full border-collapse">
        <thead><tr className="border-y border-black text-left">
          <th className="py-1">DESCRIPTION</th><th className="text-right">QTY</th><th className="text-right">PRICE</th><th className="text-right">DISC %</th>
          <th className="text-right">NETT</th><th className="text-right">VAT %</th><th className="text-right">TOTAL VALUE</th>
        </tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id} className="border-b border-neutral-300 align-top">
              <td className="py-1"><b>{l.name}</b><div className="text-[10px]">Batch: {l.batch} | Exp: {expiryText(l.expiry.slice(0, 7))}</div></td>
              <td className="text-right">{num(l.qty)} P</td><td className="text-right">{money(l.price)}</td><td className="text-right">{num(l.discPct, 2)}</td>
              <td className="text-right">{money(l.price * (1 - l.discPct / 100))}</td><td className="text-right">{num(l.vatPct, 2)}</td>
              <td className="text-right">{money(lineMath(l.price, l.qty, l.discPct, l.vatPct).total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 grid grid-cols-[1fr_16rem] gap-6">
        <div>
          <div className="min-h-16 border border-black p-2"><b>SPECIAL INSTRUCTIONS :</b> {d.comments}</div>
          <div className="mt-2"><b>PREPARED BY :</b> {d.createdByName}{d.postedByName && <> · <b>POSTED BY :</b> {d.postedByName}</>}</div>
        </div>
        <table className="w-full">
          <tbody>
            <tr><td>SUB TOTAL</td><td className="text-right">{money(t.net)}</td></tr>
            <tr><td>VAT TOTAL</td><td className="text-right">{money(t.vat)}</td></tr>
            <tr><td>EXCISE DUTY</td><td className="text-right">0.00</td></tr>
            <tr className="border-t border-black font-bold"><td>TOTAL</td><td className="text-right">{money(t.total)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-[10px]">{nowStamp()} {user.display}</p>
    </div>
  );
}
