import type { Database } from "bun:sqlite";

/**
 * Gives a cancelled image job's slot back, for the one case where the host
 * proved it never started the job: its status read said queued just before a
 * cancel it accepted. Conditional on `cancelled`, so a row that reached any
 * other state in between keeps its hold (I4, I6).
 */
export function releaseCancelledHold(sqlite: Database, jobId: string): boolean {
  const changed = sqlite
    .prepare(
      "UPDATE video_jobs SET capacityHeldUntil = NULL WHERE id = ? AND status = 'cancelled'"
    )
    .run(jobId).changes;
  return changed === 1;
}
