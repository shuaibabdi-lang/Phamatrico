"use server";

import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashPassword, requireAction, verifyPassword } from "@/lib/auth";
import { AppError, run } from "@/lib/errors";

export async function changePassword(current: string, next: string, confirm: string) {
  return run(async () => {
    const user = await requireAction();
    if (!current) throw new AppError("Enter your current password.");
    if (next.length < 8) throw new AppError("The new password must be at least 8 characters.");
    if (next !== confirm) throw new AppError("The two new passwords do not match.");
    if (next === current) throw new AppError("Choose a password different from the current one.");
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    if (!(await verifyPassword(current, u.passwordHash))) throw new AppError("The current password is incorrect.");
    await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, user.id));
    return { message: "Password changed. Use the new password the next time you sign in." };
  });
}
