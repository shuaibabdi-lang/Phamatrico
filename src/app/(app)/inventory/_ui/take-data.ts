import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

export async function loadTake(orgId: string, id: string) {
  const [take] = await db.select().from(schema.stockTakes).where(and(eq(schema.stockTakes.orgId, orgId), eq(schema.stockTakes.id, id)));
  if (!take) return null;
  const it = schema.items, l = schema.stockTakeLines;
  const lines = await db.select({ l, code: it.code, name: it.description, packSize: it.packSize, avgCost: it.avgCost, lastCost: it.lastCost })
    .from(l).innerJoin(it, eq(it.id, l.itemId)).where(eq(l.stockTakeId, id)).orderBy(asc(it.description), asc(l.batch));
  return {
    take: { ...take, createdAt: undefined, postedAt: take.postedAt?.toISOString() ?? null },
    lines: lines.map(({ l: x, code, name, packSize, avgCost, lastCost }) => ({
      id: x.id, itemId: x.itemId, code, name, packSize: Number(packSize) || 1, batch: x.batch, expiry: x.expiry,
      systemQty: x.systemQty, countedQty: x.countedQty, countedBy: x.countedByName ?? "", unitCost: Number(avgCost) || Number(lastCost) || 0,
    })),
  };
}
export type TakeData = NonNullable<Awaited<ReturnType<typeof loadTake>>>;
export type TakeLine = TakeData["lines"][number];
