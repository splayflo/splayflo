import type { Database } from "bun:sqlite";

/**
 * A `claimed` intent with no job row is store corruption, not a pending
 * submit: intent and row are inserted in one transaction, so no reader can
 * observe the middle. Deleting the orphan would unfence the client's id and
 * let a retry buy the same video twice, so the fence is promoted and retained
 * rather than removed. `cancelled` is never touched — it already fences PUT.
 */
export function promoteIntentToInconsistent(
  sqlite: Database,
  jobId: string,
  now: number
): void {
  sqlite
    .prepare(
      `UPDATE job_intents SET state = 'inconsistent', createdAt = ?
       WHERE jobId = ? AND state = 'claimed'`
    )
    .run(now, jobId);
}
