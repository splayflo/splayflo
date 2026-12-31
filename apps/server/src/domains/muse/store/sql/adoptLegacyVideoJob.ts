import type { Database } from "bun:sqlite";
import type { VideoJobRow, VideoJobStatus } from "../types";
import { promoteIntentToInconsistent } from "./promoteIntentToInconsistent";
import { readJobIntent } from "./readJobIntent";
import { readVideoJob } from "./readVideoJob";

export type AdoptLegacyInput = {
  jobId: string;
  status: VideoJobStatus;
  terminal: boolean;
  error?: string;
  now: number;
  bootToken: string;
  holdMs: number;
  ttlMs: number;
};

export type AdoptLegacyResult =
  | { outcome: "adopted"; row: VideoJobRow }
  | { outcome: "existing"; row: VideoJobRow }
  | { outcome: "prevented" }
  | { outcome: "store_inconsistent" };

/**
 * Only ever called for an **unprefixed** id: a `vj_` id is ours, so if no row
 * exists its PUT simply has not landed and adopting it would fabricate a job.
 *
 * Legacy ids are always OpenRouter regardless of the active provider, because
 * today's routes created OpenRouter ids even under Gateway (I10 in reverse:
 * the row, not the environment, decides).
 *
 * The cap does not apply. Adoption records work that is already running and
 * already billed; refusing it would hide a paid job rather than prevent one.
 */
export function adoptLegacyVideoJob(
  sqlite: Database,
  input: AdoptLegacyInput
): AdoptLegacyResult {
  const insertIntent = sqlite.prepare(
    "INSERT INTO job_intents (jobId, state, createdAt) VALUES (?, 'claimed', ?)"
  );
  const insertRow = sqlite.prepare(
    `INSERT INTO video_jobs
       (id, provider, upstreamJobId, model, status, artifactStatus, error,
        bootToken, capacityHeldUntil, materializationAttempts, createdAt, updatedAt, expiresAt)
     VALUES (?, 'openrouter', ?, NULL, ?, 'pending', ?, ?, ?, 0, ?, ?, ?)`
  );

  const run = sqlite.transaction((): AdoptLegacyResult => {
    const intent = readJobIntent(sqlite, input.jobId);
    if (intent?.state === "cancelled") {
      return { outcome: "prevented" };
    }
    if (intent?.state === "inconsistent") {
      return { outcome: "store_inconsistent" };
    }
    if (intent?.state === "claimed") {
      const existing = readVideoJob(sqlite, input.jobId);
      if (existing === null) {
        promoteIntentToInconsistent(sqlite, input.jobId, input.now);
        return { outcome: "store_inconsistent" };
      }
      return { outcome: "existing", row: existing };
    }

    insertIntent.run(input.jobId, input.now);
    insertRow.run(
      input.jobId,
      input.jobId,
      input.status,
      input.error ?? null,
      input.bootToken,
      input.terminal ? null : input.now + input.holdMs,
      input.now,
      input.now,
      input.terminal ? input.now + input.ttlMs : null
    );
    const created = readVideoJob(sqlite, input.jobId);
    if (created === null) {
      throw new Error("adoptLegacyVideoJob inserted a row it cannot read back");
    }
    return { outcome: "adopted", row: created };
  });

  return run.immediate();
}
