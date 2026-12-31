import type { Person } from "@/core/auth/types";
import { db } from "./index";
import { completions, type NewCompletion } from "./schema";
import { toLoggedCompletion } from "./toLoggedCompletion";

/** One `completions` row; its text is kept only for an admin (`toLoggedCompletion`). */
export async function logCompletion(data: NewCompletion, person: Person) {
  try {
    await db.insert(completions).values(toLoggedCompletion(data, person));
  } catch (error) {
    console.error("Failed to log completion to database:", error);
  }
}
