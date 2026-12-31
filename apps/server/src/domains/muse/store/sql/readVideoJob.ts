import type { Database } from "bun:sqlite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { videoJobs } from "@/core/db/schema";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import type { VideoJobRow } from "../types";

/**
 * Takes the raw connection rather than a Drizzle handle so callers inside a
 * `sqlite.transaction(...)` read that transaction's uncommitted state — both
 * wrap the same connection.
 */
export function readVideoJob(
  sqlite: Database,
  jobId: string
): VideoJobRow | null {
  const row =
    drizzle(sqlite)
      .select()
      .from(videoJobs)
      .where(eq(videoJobs.id, jobId))
      .get() ?? null;
  if (!row || parseAcceptedProvenance(row.acceptedProvenance) === undefined) {
    return null;
  }
  // The watcher settles an unreadable Kie decoder as a result failure. Keep
  // the owned row visible so it can be watched and report that failure.
  if (row.provider === "kie") {
    return row;
  }
  if (
    parseDispatchContract(row.dispatchContract) === undefined ||
    (row.acceptedProvenance === null) !== (row.dispatchContract === null)
  ) {
    return null;
  }
  return row;
}
