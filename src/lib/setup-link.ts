import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { appUrl } from "./mail";

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * A one-time link to /reset-password for this user. Only the token's hash is stored.
 * welcome links (new accounts) say "Set your password"; reset links say "Choose a new password".
 */
export async function passwordLink(userId: string, minutes: number, welcome = false) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.passwordResets).values({ id: tokenHash(token), userId, expiresAt: new Date(Date.now() + minutes * 60000) });
  return `${appUrl(await headers())}/reset-password?token=${token}${welcome ? "&welcome=1" : ""}`;
}
