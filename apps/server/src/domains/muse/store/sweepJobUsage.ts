import type { Database } from "bun:sqlite";
import type { JobModality } from "@splayflo/wire";
import type { ProviderId } from "@/core/llm/provider";
import type { UsageStore } from "@/core/usage/createUsageStore";
import type { UsageApp } from "@/core/usage/types";
import { USAGE_STATUS_BY_JOB_STATUS } from "./constants";
import type { VideoJobStatus } from "./types";

/** `claimVideoJob` writes the owner, the app and the model together. */
type SweptRow = {
  id: string;
  ownerId: string;
  app: UsageApp;
  modality: JobModality;
  model: string;
  provider: ProviderId;
  status: Exclude<VideoJobStatus, "queued">;
  costUsd: number | null;
  hostRequestId: string | null;
  dispatchedAt: number;
};

/**
 * Copies every job that reached a host into its usage record. A row with no
 * `dispatchedAt` was cancelled before any host call, so it is not a
 * generation; a row with no owner was made before accounts and has nobody to
 * record it against. The unique job id keeps it to one record per job, and
 * the record follows the row's later changes.
 */
export function sweepJobUsage(deps: { sqlite: Database; usage: UsageStore }): {
  inserted: number;
  updated: number;
} {
  const rows = deps.sqlite
    .query<SweptRow, []>(
      `SELECT id, ownerId, app, modality, model, provider, status, costUsd,
              hostRequestId, dispatchedAt
       FROM video_jobs
       WHERE ownerId IS NOT NULL AND dispatchedAt IS NOT NULL
         AND app IS NOT NULL AND model IS NOT NULL AND status != 'queued'`
    )
    .all();
  let inserted = 0;
  let updated = 0;
  for (const row of rows) {
    const mock = row.provider === "mock";
    const outcome = deps.usage.upsertJob({
      personId: row.ownerId,
      app: row.app,
      kind: row.modality,
      model: row.model,
      host: row.provider,
      mock,
      status: USAGE_STATUS_BY_JOB_STATUS[row.status],
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      // Only mock runs cost 0; otherwise what the host reported, or unknown.
      costUsd: mock ? 0 : row.costUsd,
      hostRequestId: row.hostRequestId,
      jobId: row.id,
      durationMs: null,
      createdAt: row.dispatchedAt,
    });
    if (outcome === "inserted") {
      inserted += 1;
    } else if (outcome === "updated") {
      updated += 1;
    }
  }
  return { inserted, updated };
}
