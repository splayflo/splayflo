import type { Database } from "bun:sqlite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { generationRuns } from "@/core/db/schema";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import { isGenerationJobLinked } from "@/domains/muse/store/sql/isGenerationJobLinked";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { isRetiredSunoResult } from "./sunoRunAudio";
import type { GenerationMediaResult } from "./types";

/** Joins the artifact publication transaction or a trusted recovery mutation. */
export function recordPublishedGenerationArtifact(
  sqlite: Database,
  row: VideoJobRow,
  hash: string
): boolean {
  const {
    id,
    upstreamJobId,
    materializerToken,
    artifactPath,
    byteLength,
    updatedAt,
  } = row;
  if (
    row.status !== "ready" ||
    row.artifactStatus !== "ready" ||
    !artifactPath ||
    !materializerToken ||
    byteLength === null ||
    !isMediaHash(hash) ||
    !isGenerationJobLinked(sqlite, id)
  ) {
    return false;
  }
  const run = drizzle(sqlite)
    .select()
    .from(generationRuns)
    .where(eq(generationRuns.runId, id))
    .get();
  if (
    !(run && !isRetiredSunoResult(run) && isPairedGenerationMedia(run, row))
  ) {
    return false;
  }
  const result = {
    kind: "media",
    hash,
    artifact: { path: artifactPath, token: materializerToken, byteLength },
  } satisfies GenerationMediaResult;
  const changed = sqlite
    .query<{ batchId: string }, [string, number, string | null, string]>(`
    UPDATE muse_generation_runs AS run
    SET result = ?, execution = 'succeeded', output = 'storing',
        finishedAt = ?,
        providerJobId = COALESCE(providerJobId, ?)
    WHERE runId = ?
      AND execution IN ('executing', 'succeeded', 'result_unknown', 'submission_unknown')
      AND output IN ('pending', 'blocked', 'missing')
      AND result IS NULL AND delivery = 'pending'
      AND deliveryReceipt IS NULL AND noticeDismissedAt IS NULL
      AND EXISTS (
        SELECT 1 FROM muse_generation_batches AS batch
        WHERE batch.batchId = run.batchId AND batch.personId = run.personId
          AND batch.status = 'accepted'
      )
    RETURNING batchId
  `)
    .get(JSON.stringify(result), updatedAt, upstreamJobId, id);
  if (!changed) {
    return false;
  }
  sqlite.run(
    `
    UPDATE muse_generation_batches
    SET revision = revision + 1, phase = CASE WHEN phase = 'queued' THEN 'running' ELSE phase END
    WHERE batchId = ?
  `,
    [changed.batchId]
  );
  return true;
}
