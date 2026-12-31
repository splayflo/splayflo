import { users } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { DEV_PERSON } from "./constants";

/**
 * Writes the development person's `users` row if it is missing, straight
 * through Drizzle: Better Auth would run the sign-up rule, and the
 * development address is on no allowed list. Runs at boot only with
 * `SPLAYFLO_DEV_IDENTITY=1`, which production refuses.
 */
export function ensureDevUser(db: AppDatabase, now: () => number): void {
  const at = new Date(now());
  db.insert(users)
    .values({
      id: DEV_PERSON.id,
      name: DEV_PERSON.name,
      email: DEV_PERSON.email,
      emailVerified: false,
      createdAt: at,
      updatedAt: at,
      role: DEV_PERSON.role,
      banned: false,
    })
    .onConflictDoNothing()
    .run();
}
