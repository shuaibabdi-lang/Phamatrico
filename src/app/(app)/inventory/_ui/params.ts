export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function readParams(sp: SearchParams) {
  const s = await sp;
  return (k: string) => {
    const v = s[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
}

export const pageOf = (v: string) => Math.max(1, Number(v) || 1);
export const sizeOf = (v: string, def = 20) => ([10, 20, 50, 100].includes(Number(v)) ? Number(v) : def);
