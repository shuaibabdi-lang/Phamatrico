import "server-only";
import { sql } from "drizzle-orm";
import type { Executor } from "@/db";

/* Document number formats. Numbers come from a per-organization counter and are never reused. */
const FORMATS = {
  customer: (n: number) => "CUS" + String(n).padStart(4, "0"),
  supplier: (n: number) => "SUP" + String(n).padStart(4, "0"),
  QUOTE: (n: number) => "QOTI" + String(n).padStart(7, "0"),
  CASH_INV: (n: number) => "CINV" + String(n).padStart(7, "0"),
  SALES_INV: (n: number) => "SINV" + String(n).padStart(7, "0"),
  CREDIT_NOTE: (n: number) => "CN" + String(n).padStart(4, "0"),
  DELIVERY_NOTE: (n: number) => "DN" + String(n).padStart(7, "0"),
  SUP_INV: (n: number) => "SPV" + (10001000 + n),
  GOODS_RET: (n: number) => "GR" + String(n).padStart(4, "0"),
  RECEIPT: (n: number) => "RCP" + (10001000 + n),
  PAYMENT: (n: number) => "SPY" + (10001000 + n),
  expense: (n: number) => "EXP" + String(n).padStart(5, "0"),
  CUSTOMER: (n: number) => "CJ" + String(n).padStart(6, "0"),
  SUPPLIER: (n: number) => "SJ" + String(n).padStart(6, "0"),
  stockTake: (n: number) => "ST" + String(n).padStart(4, "0"),
  journal: (n: number) => String(n),
} as const;

export type CounterKey = keyof typeof FORMATS;

/** Atomically take the next number for a counter. */
export async function nextNumber(ex: Executor, orgId: string, key: CounterKey): Promise<number> {
  const rows = await ex.execute<{ value: string }>(sql`
    insert into counters (org_id, key, value) values (${orgId}, ${key}, 1)
    on conflict (org_id, key) do update set value = counters.value + 1
    returning value`);
  return Number(rows[0].value);
}

export async function nextNo(ex: Executor, orgId: string, key: CounterKey): Promise<string> {
  return FORMATS[key](await nextNumber(ex, orgId, key));
}

/** Preview of the next number without taking it. */
export async function peekNo(ex: Executor, orgId: string, key: CounterKey): Promise<string> {
  const rows = await ex.execute<{ value: string }>(sql`select value from counters where org_id = ${orgId} and key = ${key}`);
  return FORMATS[key](Number(rows[0]?.value ?? 0) + 1);
}
