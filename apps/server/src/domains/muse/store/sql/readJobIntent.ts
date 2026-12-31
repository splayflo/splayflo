import type { Database } from "bun:sqlite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { jobIntents } from "@/core/db/schema";
import type { JobIntentRow } from "../types";

/** `state` is narrowed by the schema's enum, so there is nothing to validate. */
export function readJobIntent(
  sqlite: Database,
  jobId: string
): JobIntentRow | null {
  return (
    drizzle(sqlite)
      .select()
      .from(jobIntents)
      .where(eq(jobIntents.jobId, jobId))
      .get() ?? null
  );
}
