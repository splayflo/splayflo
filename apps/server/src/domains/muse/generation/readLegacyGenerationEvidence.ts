import type {
  GenerationExecution,
  GenerationOutput,
  GenerationTarget,
} from "@splayflo/wire";
import type { VideoJobRow } from "@/domains/muse/store/types";
import type { LegacyGeneration } from "./readLegacyGeneration";
import type { GenerationOwner } from "./types";

type LegacyRun = LegacyGeneration["runs"][number];
type Evidence = {
  execution: Exclude<GenerationExecution, "waiting">;
  output: GenerationOutput;
  diagnostic: string | null;
  job: VideoJobRow | null;
  deliveredNumber: number | null;
  stopRequested?: true;
};

/** Classify evidence before creating an observation row. A durable provider
 * identity and a confirmed history receipt are independent evidence. */
export function readLegacyGenerationEvidence(
  owner: GenerationOwner,
  target: GenerationTarget,
  run: LegacyRun,
  row: VideoJobRow | undefined,
  deliveredNumber: number | null,
  now: number
): Evidence | null {
  if (
    row &&
    (row.ownerId !== owner.personId ||
      row.modality !== target.kind ||
      row.id !== run.runId)
  ) {
    return null;
  }

  const job = row ?? null;
  const withState = (
    execution: Evidence["execution"],
    output: GenerationOutput,
    diagnostic: string | null
  ): Evidence => ({ execution, output, diagnostic, job, deliveredNumber });
  if (deliveredNumber !== null) {
    return withState("succeeded", "ready", null);
  }
  if (!job) {
    if (run.settledOutcome === "aborted") {
      return withState("canceled", "pending", null);
    }
    if (run.settledOutcome === "failed") {
      return withState("failed", "pending", "legacy_job_failed");
    }
    const issue = run.observingIssue;
    switch (issue) {
      case "result_unknown":
        return withState("result_unknown", "pending", issue);
      case "artifact_missing":
        return withState("succeeded", "missing", issue);
      case "artifact_blocked":
        return withState("succeeded", "blocked", issue);
      case "result_invalid":
      case "store_inconsistent":
        return withState("succeeded", "invalid", issue);
      default:
        return withState(
          "submission_unknown",
          "pending",
          issue ?? "legacy_execution_missing"
        );
    }
  }
  if (job.status === "cancelled") {
    return withState("canceled", "pending", null);
  }
  if (job.status === "failed") {
    return withState("failed", "pending", "provider_failed");
  }
  if (job.status === "ready") {
    if (job.expiresAt !== null && job.expiresAt <= now) {
      return withState("succeeded", "missing", "legacy_result_expired");
    }
    if (job.artifactStatus === "missing" || job.artifactStatus === "blocked") {
      return withState(
        "succeeded",
        job.artifactStatus,
        "legacy_result_unavailable"
      );
    }
    return withState("succeeded", "pending", null);
  }
  if (job.status === "result_unknown" || job.status === "submission_unknown") {
    return withState(job.status, "pending", job.status);
  }
  if (job.status === "running" && job.upstreamJobId) {
    const executing = withState("executing", "pending", null);
    return run.operation === "cancel"
      ? { ...executing, stopRequested: true }
      : executing;
  }
  return withState(
    "submission_unknown",
    "pending",
    "legacy_dispatch_unconfirmed"
  );
}
