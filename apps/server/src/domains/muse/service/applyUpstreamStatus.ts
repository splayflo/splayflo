import type { Database } from "bun:sqlite";
import { casTerminalVideoJob } from "../store/sql/casTerminalVideoJob";
import type { ArtifactStatus, VideoJobStatus } from "../store/types";

/**
 * Writes what a queued host said about a running job. `pending` and `running`
 * change nothing. `expired` fails the job and marks its file missing. Returns
 * the status written, or null when nothing was written (the host is still
 * working, or the row had already moved on because a Stop won).
 */
export function applyUpstreamStatus(
  sqlite: Database,
  input: {
    jobId: string;
    upstream:
      | "pending"
      | "running"
      | "ready"
      | "failed"
      | "cancelled"
      | "expired";
    error?: string;
    from?: readonly VideoJobStatus[];
    now: number;
    ttlMs: number;
  }
): "ready" | "failed" | "cancelled" | null {
  if (input.upstream === "pending" || input.upstream === "running") {
    return null;
  }
  const status = input.upstream === "expired" ? "failed" : input.upstream;
  const artifact: { artifactStatus?: ArtifactStatus } =
    input.upstream === "expired" ? { artifactStatus: "missing" } : {};
  const changed = casTerminalVideoJob(sqlite, {
    jobId: input.jobId,
    status,
    from: input.from ?? ["running", "ready"],
    ...(input.error === undefined ? {} : { error: input.error }),
    ...artifact,
    retainHold: false,
    now: input.now,
    ttlMs: input.ttlMs,
  });
  return changed ? status : null;
}
