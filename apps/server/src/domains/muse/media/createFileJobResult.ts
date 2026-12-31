import type { Database } from "bun:sqlite";
import { logEvent } from "@/core/logEvent";
import { isGenerationJobLinked } from "@/domains/muse/store/sql/isGenerationJobLinked";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { getErrorMessage } from "@/utils/getErrorMessage";
import type { FileJobResult, MediaStore } from "./types";

/**
 * Files a published run result for the job's owner. The bytes the browser
 * commits are the server's, so the browser need not send them back. A job
 * with no owner (from before sign-in), or a row that cannot be read, is
 * skipped. It never throws: the job is published whatever the filing does.
 */
export function createFileJobResult(deps: {
  sqlite: Database;
  media: MediaStore;
  fileCandidates?: (row: VideoJobRow) => Promise<void>;
  /** The generation worker files and verifies its own results. */
  skipGeneration?: boolean;
}): FileJobResult {
  return async ({ jobId, path, sha256 }) => {
    try {
      if (deps.skipGeneration && isGenerationJobLinked(deps.sqlite, jobId)) {
        return;
      }
      const row = readVideoJob(deps.sqlite, jobId);
      if (row === null) {
        logEvent("WARNING", `media filing skipped ${jobId}`, {
          reason: "the job row cannot be read",
        });
        return;
      }
      if (row.ownerId === null) {
        logEvent("INFO", `media filing skipped ${jobId}`, {
          reason: "the job has no owner",
        });
        return;
      }
      await deps.media.fileResult({ ownerId: row.ownerId, path, sha256 });
      await deps.fileCandidates?.(row);
    } catch (cause) {
      logEvent("WARNING", `media filing skipped ${jobId}`, {
        reason: getErrorMessage(cause),
      });
    }
  };
}
