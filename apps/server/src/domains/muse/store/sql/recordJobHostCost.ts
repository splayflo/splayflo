import type { Database } from "bun:sqlite";
import type { HostCost } from "@/core/llm/types";

/**
 * Keeps what a host reported about a job's bill on its row, for the usage
 * sweep to copy. A field the report leaves out keeps what the row held.
 * `updatedAt` is left alone: it dates the job's own changes, and the restore
 * drill reads a ready row's `updatedAt` as "its file was written by then".
 */
export function recordJobHostCost(
  sqlite: Database,
  jobId: string,
  cost: HostCost | undefined
): void {
  if (
    cost === undefined ||
    (cost.costUsd === undefined && cost.hostRequestId === undefined)
  ) {
    return;
  }
  sqlite
    .prepare(
      `UPDATE video_jobs
       SET costUsd = coalesce(?, costUsd),
           hostRequestId = coalesce(?, hostRequestId)
       WHERE id = ?`
    )
    .run(cost.costUsd ?? null, cost.hostRequestId ?? null, jobId);
}
