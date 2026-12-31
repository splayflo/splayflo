import type { Database } from "bun:sqlite";

export function releaseGenerationMediaPreparation(
  sqlite: Database,
  jobId: string,
  token: string
): void {
  sqlite
    .prepare(`
      UPDATE video_jobs SET bootToken = '', capacityHeldUntil = 0
      WHERE id = ? AND bootToken = ? AND provider = 'kie'
        AND status = 'queued' AND dispatchedAt IS NULL AND upstreamJobId IS NULL
    `)
    .run(jobId, token);
}
