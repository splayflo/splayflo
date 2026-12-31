import { eq } from "drizzle-orm";
import { DEV_PERSON } from "@/core/auth/constants";
import type { AllowedEmailsStore } from "@/core/auth/createAllowedEmailsStore";
import type { Person } from "@/core/auth/types";
import { users } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

/** Resolve current account eligibility for an accepted owner without a session. */
export function createGenerationOwnerReader(
  db: AppDatabase,
  allowed: AllowedEmailsStore,
  devIdentity: boolean
): (personId: string) => Person | null {
  return (personId) => {
    const row = db.select().from(users).where(eq(users.id, personId)).get();
    if (!row || row.banned === true) {
      return null;
    }
    if (devIdentity && row.id === DEV_PERSON.id) {
      return DEV_PERSON;
    }
    const invitation = allowed.get(row.email);
    return invitation
      ? {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role === "admin" ? "admin" : "user",
          kind: invitation.kind,
          mockOnly: invitation.mockOnly,
          development: false,
        }
      : null;
  };
}
