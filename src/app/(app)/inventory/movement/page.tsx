import type { Metadata } from "next";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { dmy, firstOfMonth, money, num, round4, today, wp } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { CsvButton } from "@/components/csv";
import { readParams, type SearchParams } from "../_ui/params";
import { MovementFilter } from "./filter";

export const metadata: Metadata = { title: "Stock Movement" };

const DOC_NAMES: Record<string, string> = {
  PURCHASE: "Supplier Invoice", CASH_INV: "Cash Invoice", SALES_INV: "Sales Invoice", CREDIT_NOTE: "Credit Note",
  GOODS_RETURNED: "Goods Returned", EXPIRED: "Expired Removal", EXCESS: "Excess Receipt", STOCK_TAKE: "Stock Take",
};

export default async function MovementPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("stock-move");
  const p = await readParams(searchParams);
  const itemId = p("item"), from = p("from") || firstOfMonth(), to = p("to") || today(), tab = p("tab") || "ledger";
  const [item] = itemId
    ? await db.select().from(schema.items).where(and(eq(schema.items.orgId, user.orgId), eq(schema.items.id, itemId)))
    : [];
  const pack = Number(item?.packSize) || 1;

  let body: React.ReactNode = <div className="card card-pad text-center text-muted">Choose an item to see its movements.</div>;
  if (item && tab === "ledger") {
    const m = schema.stockMovements;
    const all = await db.select().from(m).where(and(eq(m.orgId, user.orgId), eq(m.itemId, item.id), eq(m.posted, true)))
      .orderBy(m.date, m.createdAt, m.no);
    const opening = round4(all.filter((r) => r.date < from).reduce((s, r) => s + (r.io === "IN" ? r.qty : -r.qty), 0));
    const inRange = all.filter((r) => r.date >= from && r.date <= to);
    const balances: number[] = [];
    for (const r of inRange) balances.push(round4((balances.at(-1) ?? opening) + (r.io === "IN" ? r.qty : -r.qty)));
    const rows = inRange.map((r, i) => {
      const bal = balances[i];
      const area = r.partyName ? `${r.partyName}${r.docNo ? ` - ${r.docNo}` : ""}` : r.reference || r.docNo || "Adjustment";
      return {
        id: r.id, date: dmy(r.date), docNum: r.docNo || String(r.no), docName: DOC_NAMES[r.docType] ?? r.docType, area,
        qtyIn: r.io === "IN" ? wp(r.qty, pack) : "", qtyOut: r.io === "OUT" ? wp(r.qty, pack) : "", bal: wp(bal, pack),
        price: money(r.price ?? r.unitCost), total: money(r.total), doneBy: r.postedByName || r.userName,
      };
    });
    const table = [
      { id: "op", date: dmy(from), docNum: "0", docName: "OP", area: "Opening Balance", qtyIn: "", qtyOut: "", bal: wp(opening, pack), price: "0.00", total: "0.00", doneBy: "NA" },
      ...rows,
    ];
    const head = ["Date", "DocNum", "Doc Name", "Area", "QtyIn", "QtyOut", "RBal", "Price", "TotalCost", "DoneBy"];
    body = (
      <>
        <div className="mb-2 flex justify-end">
          <CsvButton filename="stock-movement.csv" header={head} rows={table.map((r) => [r.date, r.docNum, r.docName, r.area, r.qtyIn, r.qtyOut, r.bal, r.price, r.total, r.doneBy])} />
        </div>
        <div className="card overflow-hidden"><div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>{head.map((h, i) => <th key={h} className={i >= 4 && i <= 8 ? "num" : ""}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={10} className="py-6 text-center text-muted">No records to display</td></tr>}
              {table.map((r) => (
                <tr key={r.id} className={r.id === "op" ? "bg-surface-2 font-semibold" : ""}>
                  <td>{r.date}</td><td className="font-mono">{r.docNum}</td><td>{r.docName}</td><td>{r.area}</td>
                  <td className="num text-success">{r.qtyIn}</td><td className="num text-danger">{r.qtyOut}</td><td className="num font-semibold">{r.bal}</td>
                  <td className="num">{r.price}</td><td className="num">{r.total}</td><td>{r.doneBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      </>
    );
  } else if (item) {
    const sup = tab === "suppliers";
    const rows = await db.execute<{ code: string; name: string; date: string; no: string; qty: string; pw: string; price: string; bonus: string; disc: string; ref: string }>(sup
      ? sql`select coalesce(s.code, '') as code, d.supplier_name as name, d.date::text as date, d.no, l.qty, l.pw, l.price, l.bonus, l.disc_pct as disc, d.reference as ref
          from purchase_doc_lines l join purchase_docs d on d.id = l.doc_id left join suppliers s on s.id = d.supplier_id
          where l.org_id = ${user.orgId} and l.item_id = ${item.id} and d.kind = 'SUP_INV' and d.status = 'POSTED'
          order by d.date desc, d.no desc limit 200`
      : sql`select coalesce(c.code, '') as code, d.customer_name as name, d.date::text as date, d.no, l.qty, l.pw, l.price, l.bonus, l.disc_pct as disc, d.reference as ref
          from sales_doc_lines l join sales_docs d on d.id = l.doc_id left join customers c on c.id = d.customer_id
          where l.org_id = ${user.orgId} and l.item_id = ${item.id} and d.kind in ('CASH_INV','SALES_INV') and d.status = 'POSTED'
          order by d.date desc, d.no desc limit 200`);
    const head = ["Code", "Name", "Date", "Inv Num", "Qty", "Packaging", "Price", "Bonus", "Disc", ...(sup ? ["Ref", "Branch"] : [])];
    const data = rows.map((r) => [r.code, r.name, dmy(r.date), r.no, num(Number(r.qty)), r.pw || "W", money(Number(r.price)), num(Number(r.bonus)), Number(r.disc).toFixed(2), ...(sup ? [r.ref, "MAIN"] : [])]);
    body = (
      <>
        <div className="mb-2 flex justify-end"><CsvButton filename={sup ? "last-suppliers.csv" : "last-customers.csv"} header={head} rows={data} /></div>
        <div className="card overflow-hidden"><div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {data.length === 0 && <tr><td colSpan={head.length} className="py-6 text-center text-muted">No records to display</td></tr>}
              {data.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j >= 4 && j <= 8 ? "num" : ""}>{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div></div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Stock Movement Summary"
        subtitle={item ? `Filter: date between ${dmy(from)} and ${dmy(to)} and Item ${item.code} ${item.description}` : "Branch MAIN. Choose an item and a period."} />
      <MovementFilter item={item ? { id: item.id, label: `${item.code} ${item.description}` } : null} from={from} to={to} tab={tab} />
      {body}
    </>
  );
}
