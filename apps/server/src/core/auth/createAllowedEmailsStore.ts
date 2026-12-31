import { eq } from "drizzle-orm";
import { allowedEmails } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { AllowedEmail } from "./types";

export type AllowedEmailsStore = {
  /** The entry for this email, whatever its case, or null. */
  get(email: string): AllowedEmail | null;
  /** Inserts the entry, or replaces the one with the same email. */
  put(entry: AllowedEmail): void;
  /** Deletes the entry; false when there was none. */
  remove(email: string): boolean;
  /** Every entry, ordered by email. */
  list(): AllowedEmail[];
};

/**
 * Every query on `allowed_emails`. Emails are stored lowercased and looked up
 * lowercased, so an invitation matches a Google address whatever the case
 * of either.
 */
export function createAllowedEmailsStore(db: AppDatabase): AllowedEmailsStore {
  return {
    get(email) {
      return (
        db
          .select()
          .from(allowedEmails)
          .where(eq(allowedEmails.email, email.toLowerCase()))
          .get() ?? null
      );
    },
    put(entry) {
      const row = { ...entry, email: entry.email.toLowerCase() };
      db.insert(allowedEmails)
        .values(row)
        .onConflictDoUpdate({
          target: allowedEmails.email,
          set: {
            role: row.role,
            kind: row.kind,
            mockOnly: row.mockOnly,
            addedAt: row.addedAt,
          },
        })
        .run();
    },
    remove(email) {
      const removed = db
        .delete(allowedEmails)
        .where(eq(allowedEmails.email, email.toLowerCase()))
        .returning({ email: allowedEmails.email })
        .all();
      return removed.length > 0;
    },
    list() {
      return db.select().from(allowedEmails).orderBy(allowedEmails.email).all();
    },
  };
}
