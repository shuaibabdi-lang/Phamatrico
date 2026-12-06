import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { can, requirePage } from "@/lib/auth";
import { openCustomerInvoices } from "@/lib/balances";
import { DEFAULT_INVOICE, getCompany, type CompanyProfile } from "@/lib/company";
import { addDays, dmyDash, docTotals, expiryText, lineMath, money, nowHM, nowStamp, num, paymentTermText, round2, termDays } from "@/lib/format";
import { MODULES } from "@/lib/sales-core";

export const metadata: Metadata = { title: "Print" };

const LOGO = "/brand/phamatrico-logo.svg";

function companyLines(c: CompanyProfile) {
  return [
    [c.pobox && `P.O. BOX: ${c.pobox}`, c.phone && `TEL: ${c.phone}`].filter(Boolean).join("   "),
    c.address && `LOCATION: ${c.address}`, c.email && `Email: ${c.email}`, c.kraPin && `PIN No: ${c.kraPin}`, c.web && `Web: ${c.web}`,
  ].filter(Boolean) as string[];
}

/** Invoice / delivery note header: logo left, company block right of it. */
function InvoiceHead({ c }: { c: CompanyProfile }) {
  return (
    <div className="mb-3 flex items-start gap-4 border-b border-black pb-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.logo || LOGO} alt="" className="max-h-24 max-w-44 object-contain" />
      <div><div className="text-lg font-bold uppercase">{c.name}</div>{companyLines(c).map((l) => <div key={l}>{l}</div>)}</div>
    </div>
  );
}

/** Quotation / credit note header: company block left, logo right. */
function LetterHead({ c }: { c: CompanyProfile }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-6 border-b border-black pb-3">
      <div><div className="text-lg font-bold uppercase">{c.name}</div>{companyLines(c).map((l) => <div key={l}>{l}</div>)}</div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.logo || LOGO} alt="" className="max-h-24 max-w-44 object-contain" />
    </div>
  );
}

function Watermark({ c, text }: { c: CompanyProfile; text: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.logo || LOGO} alt="" className="absolute left-1/2 top-1/3 w-2/3 -translate-x-1/2 opacity-[0.07]" />
      {text && <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-30 whitespace-nowrap text-[30pt] font-bold uppercase text-black/5">{c.name}</div>}
    </div>
  );
}

function Box({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <div className="border border-black p-2">
      {rows.filter(([, v]) => v !== "" && v != null).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
    </div>
  );
}

function Signatures({ servedBy, labels }: { servedBy: string; labels: string[] }) {
  const slots = [["Served By", servedBy], ...labels.map((l, i) => [l || DEFAULT_INVOICE.sig[i], ""])];
  return (
    <div className="mt-6 break-inside-avoid">
      <div className="grid grid-cols-5 gap-3">
        {slots.map(([l, v]) => <div key={l}><div className="h-6 border-b border-black text-center">{v}</div><div className="mt-1 text-center text-[10px]">{l}</div></div>)}
      </div>
      <div className="mt-4 border border-black p-2">
        <div>Received above items in good order and condition. Please sign over company rubber stamp.</div>
        <div className="mt-4 grid grid-cols-3 gap-6"><div>Name: ________________</div><div>Signature: ____________</div><div>Date: ____________</div></div>
      </div>
    </div>
  );
}

export default async function PrintSalesDoc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ copy?: string }> }) {
  const user = await requirePage();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const D = schema.salesDocs, L = schema.salesDocLines;
  const [d] = await db.select().from(D).where(and(eq(D.orgId, user.orgId), eq(D.id, id)));
  if (!d || !can(user, MODULES[d.kind].perm)) notFound();
  const lines = await db.select().from(L).where(eq(L.docId, id)).orderBy(asc(L.lineNo));
  const [cust] = d.customerId ? await db.select().from(schema.customers).where(eq(schema.customers.id, d.customerId)) : [];
  const c = await getCompany(user.orgId);
  const inv = { ...DEFAULT_INVOICE, ...(c.invoice ?? {}) };
  const branded = d.kind === "CREDIT_NOTE" || !!cust?.registered;
  const t = docTotals(lines);
  const draft = d.status !== "POSTED" && <div className="font-bold text-red-700">DRAFT – NOT POSTED</div>;
  const place = cust ? [cust.county, cust.town].filter(Boolean).join(", ") : "";

  /* ---------- Quotation ---------- */
  if (d.kind === "QUOTE") {
    return (
      <div className="relative">
        {branded && <Watermark c={c} text={false} />}
        {branded && <LetterHead c={c} />}
        <h1 className="mb-3 text-center text-base font-bold tracking-widest">QUOTATION</h1>
        <div className="mb-3 grid grid-cols-2 gap-3">
          <Box rows={[["CUSTOMER", d.customerName], ["ADDRESS", cust?.county ?? ""], ["PHONE", cust?.phone ?? ""], ["TOWN", cust?.town ?? ""], ["CONTACT", cust?.email ?? ""]]} />
          <div className="border border-black p-2"><div><b>QUOTATION NUMBER:</b> {d.no}</div><div><b>DATE:</b> {dmyDash(d.date)}</div><div><b>SALES PERSON:</b> {d.salesRep}</div>{draft}</div>
        </div>
        <table className="w-full border-collapse">
          <thead><tr className="border-y border-black text-left">
            <th className="w-[38%] py-1">DESCRIPTION</th><th className="text-right">QTY</th><th className="text-right">PRICE</th><th className="text-right">DISC (%)</th><th className="text-right">VAT</th><th className="text-right">TOTAL NET</th>
          </tr></thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={6} className="py-3 text-center">No items</td></tr>}
            {lines.map((l) => { const m = lineMath(l.price, l.qty, l.discPct, l.vatPct); return (
              <tr key={l.id} className="border-b border-neutral-300 align-top">
                <td className="py-1"><b>{l.name}</b></td>
                <td className="text-right">{num(l.qty)}{l.pw}{l.bonus > 0 && <div className="text-[10px]">+ {num(l.bonus)} bonus</div>}</td>
                <td className="text-right">{money(l.price)}</td><td className="text-right">{num(l.discPct, 2)}</td><td className="text-right">{l.vatPct.toFixed(2)}</td>
                <td className="text-right">{money(m.net)}</td>
              </tr>); })}
          </tbody>
        </table>
        <div className="mt-4 grid grid-cols-[1fr_16rem] gap-6">
          <div><div><b>Comments:</b> {d.comments}</div><div className="mt-2"><b>Prepared by :</b> {d.createdByName}</div></div>
          <Totals rows={[["SUB TOTAL", t.base], ["TOTAL DISC", t.disc], ["TOTAL VAT", t.vat]]} total={t.total} />
        </div>
        <p className="mt-6 text-[10px]">{nowStamp()}</p>
      </div>
    );
  }

  /* ---------- Credit note (always branded) ---------- */
  if (d.kind === "CREDIT_NOTE") {
    const srcIds = lines.map((l) => l.sourceLineId).filter(Boolean) as string[];
    const refs = srcIds.length ? (await db.selectDistinct({ no: D.no }).from(L).innerJoin(D, eq(D.id, L.docId)).where(inArray(L.id, srcIds))).map((r) => r.no).join(", ") : "";
    return (
      <div className="relative">
        <Watermark c={c} text={false} />
        <LetterHead c={c} />
        <h1 className="mb-3 border-b border-black pb-1 text-center text-base font-bold tracking-widest">CREDIT NOTE</h1>
        <div className="mb-3 grid grid-cols-2 gap-3">
          <Box rows={[["A/C", cust?.code ?? ""], ["CUSTOMER", d.customerName], ["LOCATION", place], ["PHONE", cust?.phone ?? ""], ["PIN", cust?.pin ?? ""]]} />
          <div className="border border-black p-2"><div><b>CREDIT NOTE NO:</b> <b>{d.no}</b></div><div><b>REFERENCE:</b> {refs}</div><div><b>CREDIT NOTE DATE:</b> {dmyDash(d.date)}</div>{draft}</div>
        </div>
        <table className="w-full border-collapse">
          <thead><tr className="border-y border-black text-left">
            <th className="w-[34%] py-1">DESCRIPTION</th><th className="text-right">QTY</th><th className="text-right">PRICE</th><th className="text-right">DISC %</th>
            <th className="text-right">NETT</th><th className="text-right">VAT %</th><th className="text-right">TOTAL VALUE</th>
          </tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-b border-neutral-300 align-top">
                <td className="py-1"><b>{l.name}</b>{l.batch && <div className="text-[10px]">Batch: {l.batch} | Exp: {expiryText(l.expiry.slice(0, 7))}</div>}</td>
                <td className="text-right">{num(l.qty)} {l.pw}</td><td className="text-right">{money(l.price)}</td><td className="text-right">{num(l.discPct, 2)}</td>
                <td className="text-right">{money(l.price * (1 - l.discPct / 100))}</td><td className="text-right">{num(l.vatPct, 2)}</td>
                <td className="text-right">{money(lineMath(l.price, l.qty, l.discPct, l.vatPct).total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 grid grid-cols-[1fr_16rem] gap-6">
          <div>
            <div className="min-h-16 border border-black p-2"><b>SPECIAL INSTRUCTIONS :</b> {d.reason || d.comments}</div>
            <div className="mt-2"><b>CREDIT NOTE PREPARED BY :</b> {d.createdByName}</div>
          </div>
          <Totals rows={[["SUB TOTAL", t.net], ["VAT TOTAL", t.vat], ["EXCISE DUTY", 0]]} total={round2(t.net + t.vat)} />
        </div>
        <p className="mt-6 text-[10px]">{nowStamp()} {user.display}</p>
      </div>
    );
  }

  /* ---------- Delivery note (no prices) ---------- */
  if (d.kind === "DELIVERY_NOTE") {
    const [src] = d.sourceDocId ? await db.select({ no: D.no }).from(D).where(eq(D.id, d.sourceDocId)) : [];
    return (
      <div className="relative">
        {branded && <Watermark c={c} text />}
        {branded && <InvoiceHead c={c} />}
        <h1 className="mb-3 text-center"><span className="border border-black px-4 py-1 text-base font-bold tracking-widest">DELIVERY NOTE</span></h1>
        <div className="mb-3 grid grid-cols-2 gap-3">
          <Box rows={[["Code", cust?.code ?? ""], ["Name", d.customerName], ["Location / Town", place], ["Phone", cust?.phone ?? ""], ["PIN", cust?.pin ?? ""]]} />
          <div className="border border-black p-2">
            <div><b>DN No.:</b> {d.no}</div><div><b>Date:</b> {dmyDash(d.date)}</div><div><b>Invoice No.:</b> {src?.no ?? ""}</div>
            <div><b>Sales Rep:</b> {d.salesRep || d.createdByName}</div>{d.deliveredBy && <div><b>Delivered by:</b> {d.deliveredBy}</div>}{draft}
          </div>
        </div>
        <table className="w-full border-collapse">
          <thead><tr className="border-y border-black text-left"><th className="w-[80%] py-1">DESCRIPTION</th><th className="text-right">QTY</th></tr></thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={2} className="py-3 text-center">No items</td></tr>}
            {lines.map((l) => (
              <tr key={l.id} className="border-b border-neutral-300 align-top">
                <td className="py-1"><b>{l.name}</b>{l.batch && <div className="text-[10px]">Batch: {l.batch} | Exp: {expiryText(l.expiry.slice(0, 7))} | {l.pw}</div>}</td>
                <td className="text-right">{num(l.qty)} {l.pw}{l.bonus > 0 && <div className="text-[10px]">+ {num(l.bonus)} bonus</div>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {d.comments && <div className="mt-3"><b>Notes:</b> {d.comments}</div>}
        <Signatures servedBy={d.salesRep || d.createdByName} labels={inv.sig} />
        <p className="mt-6 text-[10px]">{nowStamp()}</p>
      </div>
    );
  }

  /* ---------- Cash / sales invoice ---------- */
  const days = termDays(d.payTerm);
  const copy = Number(sp.copy) || Math.max(1, d.printed);
  let outstanding = 0;
  if (inv.outstanding && cust) {
    // Opening + unpaid on posted invoices up to this one (+ this one if still a draft) − posted credit notes up to it.
    const key = `${d.date} ${d.time ?? ""}`;
    const open = (await openCustomerInvoices(db, user.orgId, cust.id)).filter((x) => x.id === d.id || x.date <= d.date);
    const docTimes = new Map((open.length ? await db.select({ id: D.id, time: D.time }).from(D).where(inArray(D.id, open.map((o) => o.id))) : []).map((r) => [r.id, r.time ?? ""]));
    let sum = Number(cust.openingBalance) + open.filter((o) => o.id === d.id || `${o.date} ${docTimes.get(o.id)}` <= key).reduce((s, o) => s + o.open, 0);
    if (d.status !== "POSTED") sum += Math.max(0, d.amount - (d.tendered == null ? (days > 0 ? 0 : d.amount) : Math.min(d.tendered, d.amount)));
    const [cn] = await db.select({ s: sql<string>`coalesce(sum(${D.amount}), 0)` }).from(D)
      .where(and(eq(D.orgId, user.orgId), eq(D.customerId, cust.id), eq(D.kind, "CREDIT_NOTE"), eq(D.status, "POSTED"), lte(D.date, d.date)));
    outstanding = round2(sum - Number(cn.s));
  }
  const pay = c.payment;
  const terms = inv.terms.filter((x) => x.trim()).map((x) => x.replaceAll("{payment}", paymentTermText(d.payTerm)));
  return (
    <div className="relative">
      {branded && <Watermark c={c} text />}
      {branded && <InvoiceHead c={c} />}
      <div className="mb-3 flex items-center justify-between">
        <span className="w-32" />
        <span className="border border-black px-4 py-1 text-base font-bold tracking-widest">{d.kind === "CASH_INV" ? inv.titleCash || DEFAULT_INVOICE.titleCash : inv.titleSales || DEFAULT_INVOICE.titleSales}</span>
        <span className="w-32 text-right font-bold">PRINT COPY - {copy}</span>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <Box rows={[["Code", cust?.code ?? ""], ["Name", d.customerName], ["Location / Town", place], ["Phone", cust?.phone ?? ""], ["PIN", cust?.pin ?? ""]]} />
        <div className="border border-black p-2">
          <div><b>Invoice No.:</b> {d.no}</div><div><b>Invoice Date:</b> {dmyDash(d.date)}</div>
          {inv.due && <div><b>Due Date:</b> {dmyDash(days > 0 ? addDays(d.date, days) : d.date)}</div>}
          {inv.ref && d.reference && <div><b>Reference:</b> {d.reference}</div>}
          {inv.ref && <div><b>Sales Rep:</b> {d.salesRep || d.createdByName}</div>}
          {d.cuNo && d.cuNo !== "00" && <div><b>CU Invoice No.:</b> {d.cuNo}</div>}
          <div><b>Print Time:</b> {nowHM()}</div>{draft}
        </div>
      </div>
      <table className="w-full border-collapse">
        <thead><tr className="border-y border-black text-left">
          <th className="w-[40%] py-1">DESCRIPTION</th><th className="w-[12%] text-right">QTY</th><th className="w-[13%] text-right">PRICE</th>
          {inv.disc && <th className="w-[9%] text-right">DISC</th>}{inv.vat && <th className="w-[9%] text-right">VAT</th>}<th className="w-[17%] text-right">TOTAL COST</th>
        </tr></thead>
        <tbody>
          {lines.length === 0 && <tr><td colSpan={6} className="py-3 text-center">No items</td></tr>}
          {lines.map((l) => (
            <tr key={l.id} className="break-inside-avoid border-b border-neutral-300 align-top">
              <td className="py-1"><b>{l.name}</b>{inv.batch && l.batch && <div className="text-[10px]">Batch: {l.batch} | Exp: {expiryText(l.expiry.slice(0, 7))} | {l.pw}</div>}</td>
              <td className="text-right">{num(l.qty)}{inv.bonus && l.bonus > 0 && <div className="text-[10px]">+ {num(l.bonus)} bonus</div>}</td>
              <td className="text-right">{money(l.price)}</td>
              {inv.disc && <td className="text-right">{num(l.discPct, 2)}%</td>}{inv.vat && <td className="text-right">{num(l.vatPct, 2)}%</td>}
              <td className="text-right">{money(lineMath(l.price, l.qty, l.discPct, l.vatPct).total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 grid break-inside-avoid grid-cols-[1fr_17rem] gap-6">
        <div>
          <div className="font-bold">TERMS AND CONDITIONS OF SALE</div>
          <ol className="ml-5 list-decimal">{terms.map((x, i) => <li key={i}>{x}</li>)}</ol>
        </div>
        <div>
          <Totals rows={[["SUB TOTAL", t.base], ["TOTAL DISC", t.disc], ["VAT TOTAL", t.vat]]} total={d.amount} />
          {inv.outstanding && cust && <div className="mt-1 flex justify-between border-t border-black pt-1 font-bold"><span>OUTSTANDING BALANCE</span><span>{money(outstanding)}</span></div>}
        </div>
      </div>
      {inv.sigs && <Signatures servedBy={d.salesRep || d.createdByName} labels={inv.sig} />}
      {branded && (
        <div className="mt-4 break-inside-avoid border border-black p-2">
          <div className="font-bold">PAYMENT DETAILS</div>
          {pay?.bank && <div>Bank Name: {pay.bank}</div>}{pay?.accName && <div>Acc Name: {pay.accName}</div>}{pay?.accNo && <div>Acc No: {pay.accNo}</div>}
          {pay?.paybill && <div>MPESA PAYBILL NO: {pay.paybill}</div>}
          <div>A/C NO: {pay?.paybillAcc || cust?.code || ""}</div>
        </div>
      )}
    </div>
  );
}

function Totals({ rows, total }: { rows: [string, number][]; total: number }) {
  return (
    <table className="w-full">
      <tbody>
        {rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="text-right">{money(v)}</td></tr>)}
        <tr className="border-t border-black bg-neutral-100 font-bold"><td className="py-1">TOTAL</td><td className="text-right">{money(total)}</td></tr>
      </tbody>
    </table>
  );
}
