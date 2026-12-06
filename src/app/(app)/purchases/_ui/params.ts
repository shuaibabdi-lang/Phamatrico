export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Read string search params with defaults. */
export async function readParams(sp: SearchParams) {
  const p = await sp;
  return (k: string, fallback = "") => (typeof p[k] === "string" ? (p[k] as string) : fallback);
}

export function like(q: string, ...fields: (string | number | null | undefined)[]) {
  if (!q) return true;
  const t = q.toLowerCase();
  return fields.some((f) => String(f ?? "").toLowerCase().includes(t));
}
