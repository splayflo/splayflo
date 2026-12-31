import type { Database } from "bun:sqlite";

export type CasReleaseMaterializerInput = {
  jobId: string;
  token: string;
  /**
   * `pending` — transient failure with attempts remaining; a backoff is set.
   * `missing` — verified upstream loss (404/410), a refusal the host repeats
   * on every read (fal's 422), or deliberate size policy.
   * `blocked` — auth/config failure, or the last attempt failed transiently.
   */
  to: "pending" | "missing" | "blocked";
  nextMaterializationAt?: number;
  now: number;
  error?: string;
};

/** Every post-claim mutation carries the token; a stale attempt changes nothing. */
export function casReleaseMaterializer(
  sqlite: Database,
  input: CasReleaseMaterializerInput
): boolean {
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
         SET artifactStatus = ?, materializerToken = NULL, tempPath = NULL,
             candidateMediaType = NULL, nextMaterializationAt = ?, updatedAt = ?,
             error = COALESCE(?, error)
       WHERE id = ? AND artifactStatus = 'materializing' AND materializerToken = ?`
    )
    .run(
      input.to,
      input.nextMaterializationAt ?? null,
      input.now,
      input.error ?? null,
      input.jobId,
      input.token
    ).changes;
  return changed === 1;
}
