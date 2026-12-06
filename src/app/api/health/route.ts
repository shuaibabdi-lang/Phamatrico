import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Liveness check for the host: 200 when the app can reach the database. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "database unreachable" }, { status: 503 });
  }
}
