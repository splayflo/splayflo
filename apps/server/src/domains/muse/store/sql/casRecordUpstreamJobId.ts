import type { Database } from "bun:sqlite";

/**
 * Durability of this id is OpenRouter's recoverability boundary (I8): once it
 * is written the remote holds the job and a restart can poll it. It is written
 * once — a second, different id would mean two provider calls, which I1
 * forbids — and the row stays `running` even while upstream reports pending.
 */
export function casRecordUpstreamJobId(
  sqlite: Database,
  jobId: string,
  upstreamJobId: string,
  now: number
): boolean {
  const changed = sqlite
    .prepare(
      `UPDATE video_jobs SET upstreamJobId = ?, updatedAt = ?
       WHERE id = ? AND status = 'running' AND upstreamJobId IS NULL`
    )
    .run(upstreamJobId, now, jobId).changes;
  return changed === 1;
}
