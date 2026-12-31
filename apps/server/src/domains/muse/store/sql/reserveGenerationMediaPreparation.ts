import type { Database } from "bun:sqlite";
import { readGenerationStoreId } from "@/domains/muse/generation/readGenerationStoreId";

export const GENERATION_PREPARATION_TOKEN_PREFIX = "generation-preparation:";

/** Queued Kie uploads count toward the limit for their modality. The preparation
 * token does not authorize a provider task and can be cleared on intact boot. */
export function reserveGenerationMediaPreparation(
  sqlite: Database,
  input: {
    jobId: string;
    ownerId: string;
    model: string;
    modality: "image" | "video";
    token: string;
    now: number;
    holdUntil: number;
    limit: number;
  }
): boolean {
  if (!sqlite.inTransaction) {
    throw new Error("Generation preparation requires an outer transaction");
  }
  const storeId = readGenerationStoreId(sqlite);
  if (!storeId) {
    return false;
  }
  return (
    sqlite
      .prepare(`
        UPDATE video_jobs
        SET bootToken = ?, capacityHeldUntil = ?
        WHERE id = ? AND ownerId = ? AND model = ?
          AND provider = 'kie' AND modality = ?
          AND status = 'queued' AND dispatchedAt IS NULL
          AND upstreamJobId IS NULL AND capacityHeldUntil = 0
          AND EXISTS (
            SELECT 1 FROM muse_generation_runs AS run
            JOIN muse_generation_batches AS batch
              ON batch.batchId = run.batchId AND batch.personId = run.personId
            WHERE run.runId = video_jobs.id AND run.personId = video_jobs.ownerId
              AND run.kind = video_jobs.modality AND run.execution = 'waiting'
              AND run.dispatchedAt IS NULL AND run.bootToken IS NULL
              AND run.providerJobId IS NULL AND run.result IS NULL
              AND run.deliveryReceipt IS NULL AND run.recoveryDiagnostic IS NULL
              AND batch.status = 'accepted' AND batch.stopRequestedAt IS NULL
              AND batch.acceptedStoreId = ?
          )
          AND EXISTS (
            SELECT 1 FROM job_intents WHERE jobId = video_jobs.id AND state = 'claimed'
          )
          AND (
            SELECT count(*) FROM video_jobs AS held
            WHERE held.modality = video_jobs.modality
              AND held.provider != 'mock' AND held.capacityHeldUntil > ?
          ) < ?
      `)
      .run(
        input.token,
        input.holdUntil,
        input.jobId,
        input.ownerId,
        input.model,
        input.modality,
        storeId,
        input.now,
        input.limit
      ).changes === 1
  );
}
