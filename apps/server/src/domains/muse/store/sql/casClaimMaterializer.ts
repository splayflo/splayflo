import type { Database } from "bun:sqlite";

export type CasClaimMaterializerInput = {
  jobId: string;
  token: string;
  tempPath: string;
  now: number;
  maxAttempts: number;
};

/**
 * The one mutation that cannot predicate on the new token — it *is* the gate.
 * A loser matches zero rows, creates no file and polls instead (I5). The
 * attempt counter increments before any I/O, so a crash mid-attempt spends its
 * claim and a crash loop cannot reset the budget forever.
 */
export function casClaimMaterializer(
  sqlite: Database,
  input: CasClaimMaterializerInput
): boolean {
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
         SET artifactStatus = 'materializing', materializerToken = ?, tempPath = ?,
             materializationAttempts = materializationAttempts + 1,
             nextMaterializationAt = NULL, updatedAt = ?
       WHERE id = ?
         AND artifactStatus = 'pending'
         AND materializerToken IS NULL
         AND materializationAttempts < ?
         AND (nextMaterializationAt IS NULL OR nextMaterializationAt <= ?)`
    )
    .run(
      input.token,
      input.tempPath,
      input.now,
      input.jobId,
      input.maxAttempts,
      input.now
    ).changes;
  return changed === 1;
}
