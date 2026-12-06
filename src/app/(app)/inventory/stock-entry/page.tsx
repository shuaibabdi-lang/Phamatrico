import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/lib/auth";
import { dmy } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { readParams, type SearchParams } from "../_ui/params";
import { loadTake } from "../_ui/take-data";
import { CountSheet } from "./sheet";

export const metadata: Metadata = { title: "Stock Take Entry" };

export default async function StockEntryPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePage("st-entry");
  const p = await readParams(searchParams);
  const t = schema.stockTakes;
  const open = await db.select().from(t).where(and(eq(t.orgId, user.orgId), eq(t.status, "COUNTING"))).orderBy(desc(t.createdAt));
  const id = p("take") || (open.length === 1 ? open[0].id : "");
  const data = id ? await loadTake(user.orgId, id) : null;
  return (
    <>
      <PageHeader title="Stock Take Entry" subtitle="Enter what is on the shelf in whole packs (W) and pieces (P). Counts save to the open stock take." />
      {!data && (
        <div className="card card-pad">
          {open.length === 0 ? <p className="text-muted">No stock take is open for counting. Ask a manager to start one in Stock Take Manager.</p> : (
            <ul className="space-y-2">{open.map((o) => (
              <li key={o.id}><Link className="link" href={`/inventory/stock-entry?take=${o.id}`}>{o.no}</Link> · {dmy(o.date)} · {o.description || "No description"} · {o.subgroup ?? "All items"}</li>
            ))}</ul>
          )}
        </div>
      )}
      {data && data.take.status !== "COUNTING" && <p className="msg-info">Stock take {data.take.no} is {data.take.status === "POSTED" ? "posted" : "cancelled"}, so counts can no longer change.</p>}
      {data && data.take.status === "COUNTING" && <CountSheet key={data.take.id} data={data} />}
    </>
  );
}
