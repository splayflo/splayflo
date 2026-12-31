import type { Database } from "bun:sqlite";

/**
 * A pending file whose attempts are used up can never be claimed again
 * (`casClaimMaterializer` refuses it). It becomes `blocked`, which the result
 * route reports and `?retry=1` resets.
 */
export function casBlockExhaustedArtifact(
  sqlite: Database,
  input: { jobId: string; maxAttempts: number; now: number }
): boolean {
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
         SET artifactStatus = 'blocked', nextMaterializationAt = NULL, updatedAt = ?
       WHERE id = ? AND artifactStatus = 'pending' AND materializerToken IS NULL
         AND materializationAttempts >= ?`
    )
    .run(input.now, input.jobId, input.maxAttempts).changes;
  return changed === 1;
}
