import type { Database } from "bun:sqlite";
import type { AcceptedProvenance, JobModality } from "@splayflo/wire";
import type { DispatchContract } from "@/core/llm/contracts/types";
import type { ProviderId } from "@/core/llm/provider";
import type { UsageApp } from "@/core/usage/types";
import type { VideoJobRow } from "../types";
import { isGenerationJobLinked } from "./isGenerationJobLinked";
import { promoteIntentToInconsistent } from "./promoteIntentToInconsistent";
import { readJobIntent } from "./readJobIntent";
import { readVideoJob } from "./readVideoJob";

export type ClaimVideoJobInput = {
  jobId: string;
  accepted?: AcceptedProvenance;
  dispatchContract?: DispatchContract;
  modality: JobModality;
  provider: ProviderId;
  model: string;
  /** The person who submitted it. */
  ownerId: string;
  /** The app the submit came from; the usage sweep copies it. */
  app: UsageApp;
  now: number;
  bootToken: string;
  /** This kind's limit: live holds of the same kind that are not mock. */
  maxConcurrent: number;
  holdMs: number;
};

export type ClaimVideoJobResult =
  | { outcome: "created"; row: VideoJobRow }
  | { outcome: "existing"; row: VideoJobRow }
  | { outcome: "prevented" }
  | { outcome: "store_inconsistent" }
  | { outcome: "at_capacity" };

type QueueInput = Omit<ClaimVideoJobInput, "maxConcurrent" | "holdMs">;

function insertQueuedVideoJob(
  sqlite: Database,
  input: QueueInput,
  heldUntil: number
): void {
  const insertIntent = sqlite.prepare(
    "INSERT INTO job_intents (jobId, state, createdAt) VALUES (?, 'claimed', ?)"
  );
  const insertRow = sqlite.prepare(
    `INSERT INTO video_jobs
       (id, modality, provider, upstreamJobId, model, status, artifactStatus,
        bootToken, capacityHeldUntil, materializationAttempts, createdAt,
        updatedAt, ownerId, app, acceptedProvenance, dispatchContract)
     VALUES (?, ?, ?, NULL, ?, 'queued', 'pending', ?, ?, 0, ?, ?, ?, ?, ?, ?)`
  );
  insertIntent.run(input.jobId, input.now);
  insertRow.run(
    input.jobId,
    input.modality,
    input.provider,
    input.model,
    input.bootToken,
    heldUntil,
    input.now,
    input.now,
    input.ownerId,
    input.app,
    input.accepted === undefined ? null : JSON.stringify(input.accepted),
    input.dispatchContract === undefined
      ? null
      : JSON.stringify(input.dispatchContract)
  );
}

/** A generation child reserves the legacy identity in acceptance's transaction.
 * Its capacity hold is acquired only with the paired dispatch claim. */
export function reserveGenerationVideoJob(
  sqlite: Database,
  input: QueueInput
): void {
  if (!sqlite.inTransaction) {
    throw new Error(
      "Generation media reservation requires an outer transaction"
    );
  }
  insertQueuedVideoJob(sqlite, input, 0);
}

/**
 * PUT's store half. Intent, row and capacity are one transaction, so an
 * external reader sees both tables or neither (that is what makes a claimed
 * orphan provably corruption rather than a job in flight), and a capacity
 * refusal leaves nothing behind that could claim work never dispatched.
 *
 * The row is inserted `queued`: nothing has been dispatched yet (I3). The
 * caller CASes `queued → running` outside this transaction, immediately
 * before the paid call.
 *
 * Capacity is counted per kind, so running videos never block an image and
 * the reverse. Mock rows bill nobody and count for neither.
 */
export function claimVideoJob(
  sqlite: Database,
  input: ClaimVideoJobInput
): ClaimVideoJobResult {
  const countLive = sqlite.query<{ live: number }, [JobModality, number]>(
    `SELECT count(*) AS live FROM video_jobs
     WHERE modality = ? AND provider != 'mock' AND capacityHeldUntil > ?`
  );

  const run = sqlite.transaction((): ClaimVideoJobResult => {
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
    // A prevented or damaged linked child cannot become a legacy submit if
    // its legacy row is missing. An unlinked caller retains the old path.
    if (isGenerationJobLinked(sqlite, input.jobId)) {
      return { outcome: "prevented" };
    }

    const live = countLive.get(input.modality, input.now)?.live ?? 0;
    if (live >= input.maxConcurrent) {
      return { outcome: "at_capacity" };
    }

    insertQueuedVideoJob(sqlite, input, input.now + input.holdMs);
    const created = readVideoJob(sqlite, input.jobId);
    if (created === null) {
      throw new Error("claimVideoJob inserted a row it cannot read back");
    }
    return { outcome: "created", row: created };
  });

  return run.immediate();
}
