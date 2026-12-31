import type { Database } from "bun:sqlite";
import type { ArtifactStatus, VideoJobStatus } from "../types";

export type TerminalStatus = "ready" | "failed" | "cancelled";

export type CasTerminalInput = {
  jobId: string;
  status: TerminalStatus;
  /** Accepted source states. Naming them is what makes the race decidable. */
  from: readonly VideoJobStatus[];
  error?: string;
  artifactStatus?: ArtifactStatus;
  /**
   * `true` only for a dispatched OpenRouter Stop: the provider publishes no
   * cancel endpoint, so releasing the slot would let repeated "cancelling"
   * submit unlimited running jobs. The original deadline is kept as-is; there
   * is no code path that extends it.
   */
  retainHold: boolean;
  now: number;
  ttlMs: number;
};

/**
 * There is deliberately no generic "terminal means release the hold" helper:
 * three terminal states retain it and the difference is the whole point of the
 * §4 hold table.
 */
export function casTerminalVideoJob(
  sqlite: Database,
  input: CasTerminalInput
): boolean {
  const placeholders = input.from.map(() => "?").join(", ");
  const hold = input.retainHold ? "capacityHeldUntil" : "NULL";
  const artifact = input.artifactStatus === undefined ? "artifactStatus" : "?";
  const parameters: (string | number | null)[] = [input.status];
  if (input.artifactStatus !== undefined) {
    parameters.push(input.artifactStatus);
  }
  parameters.push(
    input.error ?? null,
    input.now,
    input.now + input.ttlMs,
    input.jobId,
    ...input.from
  );

  const changed = sqlite
    .prepare(
      `UPDATE video_jobs
         SET status = ?, artifactStatus = ${artifact}, error = ?,
             capacityHeldUntil = ${hold}, updatedAt = ?, expiresAt = ?
       WHERE id = ? AND status IN (${placeholders})`
    )
    .run(...parameters).changes;
  return changed === 1;
}
