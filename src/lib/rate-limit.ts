import "server-only";
import { headers } from "next/headers";
import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/* Failure counters kept in Postgres, so lockouts hold across restarts and several app instances. */

export const WINDOW_MIN = 15;
export const LIMITS = { email: 5, ip: 30, reset: 3 } as const;

export async function clientIp() {
  const h = await headers();
  // The last entry is the one added by our own proxy; earlier entries can be forged by the client.
  return (h.get("x-forwarded-for")?.split(",").at(-1) || h.get("x-real-ip") || "local").trim();
}

/** Minutes until the first of these keys unlocks, or 0 when none is locked. */
export async function lockedFor(keys: string[]) {
  const rows = await db.select({ until: schema.loginAttempts.lockedUntil }).from(schema.loginAttempts).where(inArray(schema.loginAttempts.key, keys));
  const until = Math.max(0, ...rows.map((r) => (r.until ? r.until.getTime() : 0)));
  return until > Date.now() ? Math.ceil((until - Date.now()) / 60000) : 0;
}

/** Count one failure per key; a key that reaches its limit inside the window is locked for the window. */
export async function recordFailure(entries: { key: string; limit: number }[]) {
  for (const { key, limit } of entries) {
    await db.execute(sql`
      insert into login_attempts (key, failures, first_at) values (${key}, 1, now())
      on conflict (key) do update set
        failures = case when login_attempts.first_at < now() - make_interval(mins => ${WINDOW_MIN}) then 1 else login_attempts.failures + 1 end,
        first_at = case when login_attempts.first_at < now() - make_interval(mins => ${WINDOW_MIN}) then now() else login_attempts.first_at end,
        locked_until = case
          when login_attempts.first_at >= now() - make_interval(mins => ${WINDOW_MIN}) and login_attempts.failures + 1 >= ${limit}
          then now() + make_interval(mins => ${WINDOW_MIN}) else login_attempts.locked_until end`);
  }
}

export async function clearFailures(keys: string[]) {
  await db.delete(schema.loginAttempts).where(inArray(schema.loginAttempts.key, keys));
}
