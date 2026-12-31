import type { Database } from "bun:sqlite";
import type { VideoJobStatus } from "../types";

export type CasUnknownInput = {
  jobId: string;
  status: "submission_unknown" | "result_unknown";
  from: readonly VideoJobStatus[];
  /**
   * From artifact `pending` the unknown transition owns both axes and clears
   * ownership. From `materializing` it must NOT: the token owner is still
   * running and must be allowed to publish durable bytes into `ready`, or to
   * finish its own token-bound failure CAS. Clearing here would let GC see an
   * indefinitely materializing unknown, or discard bytes already on disk.
   */
  clearArtifactOwnership: boolean;
  now: number;
  ttlMs: number;
  error?: string;
};

/** Both unknown states retain the original hold for its remaining window. */
export function casUnknownVideoJob(
  sqlite: Database,
  input: CasUnknownInput
): boolean {
  const placeholders = input.from.map(() => "?").join(", ");
  const artifactClause = input.clearArtifactOwnership
    ? `artifactStatus = 'missing', materializerToken = NULL, tempPath = NULL,
       candidateMediaType = NULL, nextMaterializationAt = NULL,`
    : "";
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
         SET status = ?, ${artifactClause} updatedAt = ?, expiresAt = ?,
             error = COALESCE(?, error)
       WHERE id = ? AND status IN (${placeholders})`
    )
    .run(
      input.status,
      input.now,
      input.now + input.ttlMs,
      input.error ?? null,
      input.jobId,
      ...input.from
    ).changes;
  return changed === 1;
}
