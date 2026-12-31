import type { Database } from "bun:sqlite";
import type { JobModality } from "@splayflo/wire";
import type { ProviderId } from "@/core/llm/provider";
import { readGenerationStoreId } from "@/domains/muse/generation/readGenerationStoreId";
import { isGenerationJobLinked } from "./isGenerationJobLinked";

/**
 * The single commit point before a paid call. `queued` is the only accepted
 * source state, so recovery can always tell "never started" from "probably
 * billed" (I3). The hold is deliberately untouched (I6). `dispatchedAt` marks
 * the row as a generation for the usage sweep: a job cancelled while queued
 * never reached a host, so it never gets one.
 */
export function casDispatchVideoJob(
  sqlite: Database,
  jobId: string,
  now: number
): boolean {
  if (isGenerationJobLinked(sqlite, jobId)) {
    return false;
  }
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs SET status = 'running', dispatchedAt = ?, updatedAt = ?
       WHERE id = ? AND status = 'queued'`
    )
    .run(now, now, jobId).changes;
  return changed === 1;
}

/** Acquires capacity only on the accepted reserved row, inside the paired
 * generation transaction. Mock dispatch never takes a paid hold. */
export function casDispatchGenerationMedia(
  sqlite: Database,
  input: {
    jobId: string;
    ownerId: string;
    provider: ProviderId;
    model: string;
    modality: JobModality;
    now: number;
    bootToken: string;
    preparationToken?: string;
    limit: number;
    holdMs: number;
  }
): boolean {
  if (!sqlite.inTransaction) {
    throw new Error("Generation dispatch requires an outer transaction");
  }
  const storeId = readGenerationStoreId(sqlite);
  if (!storeId) {
    return false;
  }
  return (
    sqlite
      .prepare(`
    UPDATE video_jobs
    SET status = 'running', dispatchedAt = ?, updatedAt = ?, bootToken = ?,
        capacityHeldUntil = CASE WHEN provider = 'mock' THEN 0 ELSE ? END
    WHERE id = ? AND ownerId = ? AND provider = ? AND model = ? AND modality = ?
      AND status = 'queued' AND dispatchedAt IS NULL AND upstreamJobId IS NULL
      AND (
        (? IS NULL AND capacityHeldUntil = 0)
        OR (? IS NOT NULL AND bootToken = ? AND capacityHeldUntil > ?)
      )
      AND EXISTS (
        SELECT 1 FROM muse_generation_runs AS run
        JOIN muse_generation_batches AS batch
          ON batch.batchId = run.batchId AND batch.personId = run.personId
        WHERE run.runId = video_jobs.id AND run.personId = video_jobs.ownerId
          AND run.kind = video_jobs.modality AND run.execution = 'waiting'
          AND batch.status = 'accepted' AND batch.stopRequestedAt IS NULL
          AND batch.acceptedStoreId = ?
      )
      AND EXISTS (
        SELECT 1 FROM job_intents WHERE jobId = video_jobs.id AND state = 'claimed'
      )
      AND (provider = 'mock' OR (
        SELECT COUNT(*) FROM video_jobs AS held
        WHERE held.modality = video_jobs.modality AND held.id != video_jobs.id
          AND held.provider != 'mock'
          AND held.capacityHeldUntil > ?
      ) < ?)
  `)
      .run(
        input.now,
        input.now,
        input.bootToken,
        input.now + input.holdMs,
        input.jobId,
        input.ownerId,
        input.provider,
        input.model,
        input.modality,
        input.preparationToken ?? null,
        input.preparationToken ?? null,
        input.preparationToken ?? null,
        input.now,
        storeId,
        input.now,
        input.limit
      ).changes === 1
  );
}
