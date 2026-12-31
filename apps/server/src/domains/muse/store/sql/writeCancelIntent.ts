import type { Database } from "bun:sqlite";
import { readJobIntent } from "./readJobIntent";

export type WriteCancelIntentResult =
  | { outcome: "tombstoned" }
  | { outcome: "claimed_exists" }
  | { outcome: "already_cancelled" }
  | { outcome: "inconsistent" };

/**
 * DELETE's store half. With no prior intent the tombstone stands and a later
 * PUT answers `prevented` without creating a row (I2). A `claimed` intent is
 * left untouched: cancelling a real job is a job-row transition, not an intent
 * rewrite, and overwriting it would erase the link to a running, billing job.
 */
export function writeCancelIntent(
  sqlite: Database,
  jobId: string,
  now: number
): WriteCancelIntentResult {
  const insert = sqlite.prepare(
    "INSERT OR IGNORE INTO job_intents (jobId, state, createdAt) VALUES (?, 'cancelled', ?)"
  );

  const run = sqlite.transaction((): WriteCancelIntentResult => {
    const existing = readJobIntent(sqlite, jobId);
    if (existing === null) {
      insert.run(jobId, now);
      return { outcome: "tombstoned" };
    }
    if (existing.state === "claimed") {
      return { outcome: "claimed_exists" };
    }
    if (existing.state === "cancelled") {
      return { outcome: "already_cancelled" };
    }
    return { outcome: "inconsistent" };
  });

  return run.immediate();
}
