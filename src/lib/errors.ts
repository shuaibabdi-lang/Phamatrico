/* A user-facing error. Server actions catch it and return the message instead of crashing. */
export class AppError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = "AppError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; field?: string };

/** Wrap a server action body: AppErrors become { ok:false }, anything else is logged and reported generically. */
export async function run<T>(fn: () => Promise<{ message?: string; data?: T } | void>): Promise<ActionResult<T>> {
  try {
    const r = (await fn()) || {};
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, field: e.field };
    // redirect() and notFound() throw special errors that must propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
