import type { Database } from "bun:sqlite";
import type { JobModality } from "@splayflo/wire";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import type { ProviderId } from "@/core/llm/provider";
import type { ImageWarning } from "@/core/llm/types";
import { recordPublishedGenerationArtifact } from "@/domains/muse/generation/recordPublishedGenerationArtifact";
import { isGenerationJobLinked } from "./isGenerationJobLinked";
import { readVideoJob } from "./readVideoJob";

export type CasPublishArtifactInput = {
  jobId: string;
  token: string;
  provider: ProviderId;
  modality: JobModality;
  artifactPath: string;
  byteLength: number;
  mediaType: string;
  sha256?: string;
  /**
   * A synchronous image handler's dropped features. The statement that sets
   * `ready` writes them, so a status read never sees the result without them.
   * A queued handler reports none.
   */
  warnings?: readonly ImageWarning[];
  now: number;
  ttlMs: number;
};

/**
 * Two handler-kind statements, deliberately not one generic helper.
 *
 * A synchronous handler moves BOTH axes: generation and local publication
 * become ready together, because an artifact reaching `ready` while the job
 * still read `running` would let a cancel arrive and delete a finished
 * artifact. It also accepts `result_unknown` as a source, which is the one
 * narrow repair edge — durable bytes found later are published rather than
 * discarded. It writes the handler's warnings in the same statement.
 *
 * A queued handler's poll already made the job `ready`, so publication moves
 * only the artifact axis.
 *
 * Zero rows matched means cancellation won; the caller deletes its own files.
 */
export function casPublishArtifact(
  sqlite: Database,
  input: CasPublishArtifactInput
): boolean {
  const { sha256, jobId } = input;
  if (sha256 === undefined || !isGenerationJobLinked(sqlite, jobId)) {
    return publish(sqlite, input);
  }
  return sqlite
    .transaction(() => {
      if (!publish(sqlite, input)) {
        return false;
      }
      const row = readVideoJob(sqlite, jobId);
      if (row) {
        recordPublishedGenerationArtifact(sqlite, row, sha256);
      }
      return true;
    })
    .immediate();
}

function publish(sqlite: Database, input: CasPublishArtifactInput): boolean {
  const expiresAt = input.now + input.ttlMs;
  if (isSynchronousJob(input.provider, input.modality)) {
    const warnings =
      input.warnings === undefined || input.warnings.length === 0
        ? null
        : JSON.stringify(input.warnings);
    const changed = sqlite
      .prepare(
        `UPDATE video_jobs
             SET status = 'ready', artifactStatus = 'ready', artifactPath = ?,
                 byteLength = ?, mediaType = ?, warnings = ?,
                 candidateMediaType = NULL, nextMaterializationAt = NULL,
                 capacityHeldUntil = NULL, updatedAt = ?, expiresAt = ?
           WHERE id = ? AND status IN ('running', 'result_unknown')
             AND artifactStatus = 'materializing' AND materializerToken = ?`
      )
      .run(
        input.artifactPath,
        input.byteLength,
        input.mediaType,
        warnings,
        input.now,
        expiresAt,
        input.jobId,
        input.token
      ).changes;
    return changed === 1;
  }
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
           SET artifactStatus = 'ready', artifactPath = ?, byteLength = ?,
               mediaType = ?, candidateMediaType = NULL,
               nextMaterializationAt = NULL, updatedAt = ?, expiresAt = ?
         WHERE id = ? AND status = 'ready'
           AND artifactStatus = 'materializing' AND materializerToken = ?`
    )
    .run(
      input.artifactPath,
      input.byteLength,
      input.mediaType,
      input.now,
      expiresAt,
      input.jobId,
      input.token
    ).changes;
  return changed === 1;
}
