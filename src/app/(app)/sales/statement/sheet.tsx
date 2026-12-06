import type { Statement } from "@/lib/balances";
import { dmy, money } from "@/lib/format";

const amt = (n: number) => (n < 0 ? `-${money(-n)}` : money(n));
const ymd = (iso: string) => iso.replaceAll("-", "/");
const TYPE: Record<string, string> = { INV: "INV", CSH: "CSH", RCP: "RCP", CRN: "CRN", DJN: "DJN", CJN: "CJN" };

/** Printable customer statement sheet (section 7 layout). Shared by the screen and the print page. */
export function StatementSheet({ s, code, name, start, end, companyName, stamp }: {
  s: Statement; code: string; name: string; start: string; end: string; companyName: string | null; stamp: string;
}) {
  return (
    <div className="text-[12px]">
      {companyName && <div className="text-center text-base font-bold uppercase">{companyName}</div>}
      <div className="text-center text-sm font-bold tracking-widest">CUSTOMER STATEMENTS</div>
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <div><div>Account No: <b>{code}</b></div><div>NAME: <b>{name.toUpperCase()}</b></div></div>
        <div>Period : {ymd(start)} to {ymd(end)}</div>
      </div>
      <table className="mt-3 w-full border-collapse">
        <thead><tr className="border-y border-current text-left">
          <th className="py-1">DATE</th><th>TYPE</th><th>REFERENCE</th><th>DESCRIPTION</th><th className="text-right">DEBIT</th><th className="text-right">CREDIT</th><th className="text-right">RUNNING BALANCE</th>
        </tr></thead>
        <tbody>
          <tr className="border-b border-neutral-300">
            <td className="py-1">{dmy(start)}</td><td>B/F</td><td>B/F</td><td>Balance Brought Forward</td>
            <td className="text-right">{money(Math.max(s.bf, 0))}</td><td className="text-right">{money(Math.max(-s.bf, 0))}</td><td className="text-right">{amt(s.bf)}</td>
          </tr>
          {s.lines.length === 0 && <tr><td colSpan={7} className="py-4 text-center opacity-70">No posted transactions in this period.</td></tr>}
          {s.lines.map((l, i) => (
            <tr key={`${l.doc_id}-${l.type}-${i}`} className="border-b border-neutral-300">
              <td className="py-1">{dmy(l.date)}</td><td>{TYPE[l.type] ?? l.type}</td><td>{l.ref}</td><td>{l.descr}</td>
              <td className="text-right">{l.dr ? money(l.dr) : ""}</td><td className="text-right">{l.cr ? money(l.cr) : ""}</td><td className="text-right">{amt(l.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 text-right text-sm font-bold">TOTAL DUE: {amt(s.total)}</div>
      <div className="mt-3 grid grid-cols-4 border border-current text-center">
        {["CURRENT MONTH", "1 MONTH", "2 MONTHS", "3 MONTHS"].map((h, i) => (
          <div key={h} className={i ? "border-l border-current" : ""}>
            <div className="border-b border-current py-1 text-[11px] font-bold">{h}</div><div className="py-1">{amt(s.ageing[i])}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 text-[10px] opacity-70">{stamp}</div>
    </div>
  );
}
