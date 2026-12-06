import type { StatementLine } from "@/lib/balances";
import { dmy, money } from "@/lib/format";

export type SheetData = { bf: number; lines: StatementLine[]; total: number; ageing: [number, number, number, number] };

/** Supplier statement table: B/F row, movements with running balance, total due and ageing boxes. Shared by the screen and the print page. */
export function StatementSheet({ s, print }: { s: SheetData; print?: boolean }) {
  const cell = print ? "border-b border-neutral-300 py-1 pr-2" : "";
  const n = print ? "text-right" : "num";
  return (
    <>
      <table className={print ? "w-full border-collapse" : "tbl"}>
        <thead><tr className={print ? "border-y border-black text-left" : ""}>
          <th>DATE</th><th>TYPE</th><th>REFERENCE</th><th>DESCRIPTION</th><th className={n}>DEBIT</th><th className={n}>CREDIT</th><th className={n}>RUNNING BALANCE</th>
        </tr></thead>
        <tbody>
          <tr className="font-semibold">
            <td className={cell} /><td className={cell}>B/F</td><td className={cell} /><td className={cell}>Balance Brought Forward</td>
            <td className={`${cell} ${n}`}>{s.bf < 0 ? money(-s.bf) : ""}</td><td className={`${cell} ${n}`}>{s.bf >= 0 ? money(s.bf) : ""}</td><td className={`${cell} ${n}`}>{money(s.bf)}</td>
          </tr>
          {s.lines.length === 0 && <tr><td colSpan={7} className={`${cell} py-6 text-center text-muted`}>No posted transactions in this period.</td></tr>}
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td className={cell}>{dmy(l.date)}</td><td className={cell}>{l.type}</td><td className={cell}>{l.ref}</td><td className={cell}>{l.descr}</td>
              <td className={`${cell} ${n}`}>{l.dr ? money(l.dr) : ""}</td><td className={`${cell} ${n}`}>{l.cr ? money(l.cr) : ""}</td><td className={`${cell} ${n}`}>{money(l.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={`flex justify-end ${print ? "mt-3" : "border-t border-line px-4 py-3"} text-base`}>TOTAL DUE:&nbsp;<b>{money(s.total)}</b></div>
      <div className={`grid grid-cols-4 ${print ? "mt-3 border border-black" : "border-t border-line"}`}>
        {["CURRENT MONTH", "1 MONTH", "2 MONTHS", "3 MONTHS"].map((label, i) => (
          <div key={label} className={`p-2 text-center ${i ? (print ? "border-l border-black" : "border-l border-line") : ""}`}>
            <div className="text-xs font-semibold">{label}</div><div className="font-mono">{money(s.ageing[i])}</div>
          </div>
        ))}
      </div>
    </>
  );
}
