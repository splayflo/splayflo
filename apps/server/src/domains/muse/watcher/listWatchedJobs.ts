import type { Database } from "bun:sqlite";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { isGenerationJobLinked } from "@/domains/muse/store/sql/isGenerationJobLinked";
import type { VideoJobRow } from "@/domains/muse/store/types";

/**
 * Every row the watcher has work on: a queued host's running job with a host
 * id, its ready job whose file is not saved yet, or a linked synchronous
 * publication claim. Oldest first.
 */
export function listWatchedJobs(sqlite: Database): { id: string }[] {
  return sqlite
    .query<
      Pick<
        VideoJobRow,
        | "id"
        | "provider"
        | "modality"
        | "status"
        | "upstreamJobId"
        | "artifactStatus"
      >,
      []
    >(
      `SELECT id, provider, modality, status, upstreamJobId, artifactStatus FROM video_jobs
        WHERE (status = 'running' AND upstreamJobId IS NOT NULL)
           OR (status = 'ready' AND artifactStatus IN ('pending', 'materializing'))
           OR (status IN ('running', 'result_unknown') AND artifactStatus = 'materializing')
        ORDER BY createdAt`
    )
    .all()
    .filter((row) => {
      if (isSynchronousJob(row.provider, row.modality)) {
        return (
          row.artifactStatus === "materializing" &&
          (row.status === "running" || row.status === "result_unknown") &&
          isGenerationJobLinked(sqlite, row.id)
        );
      }
      return (
        row.status === "ready" ||
        (row.status === "running" && row.upstreamJobId !== null)
      );
    })
    .map(({ id }) => ({ id }));
}
