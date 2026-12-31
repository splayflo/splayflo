import type { VideoCancelOutcome } from "../types";
import type { VideoExecutionTarget, VideoObservingIssue } from "./types";

export type CancelLedgerAction =
  | { type: "settle"; outcome: "failed" | "aborted" }
  | {
      type: "observe";
      issue: VideoObservingIssue;
      execution: Extract<VideoExecutionTarget, { kind: "resume" | "cancel" }>;
    }
  | {
      type: "transition";
      execution: VideoExecutionTarget;
    }
  | {
      type: "keep_pending";
      execution: Extract<VideoExecutionTarget, { kind: "cancel" }>;
      retryAfterMs?: number;
    };

type CancelLedgerOptions = {
  clientMinted: boolean;
  context: VideoExecutionTarget["context"];
};

export function cancelLedgerAction(
  outcome: VideoCancelOutcome,
  jobId: string,
  options: CancelLedgerOptions
): CancelLedgerAction {
  const cancelTarget = {
    kind: "cancel" as const,
    jobId,
    context: options.context,
  };
  const resumeTarget = {
    kind: "resume" as const,
    jobId,
    context: options.context,
  };

  if (outcome.outcome === "cancelled" || outcome.outcome === "abandoned") {
    return { type: "settle", outcome: "aborted" };
  }

  if (outcome.outcome === "prevented") {
    return { type: "settle", outcome: "aborted" };
  }

  if (outcome.outcome === "missing") {
    if (options.clientMinted) {
      return {
        type: "observe",
        issue: "fencing_missing",
        execution: cancelTarget,
      };
    }
    return { type: "settle", outcome: "aborted" };
  }

  if (outcome.outcome === "already_terminal") {
    if (outcome.status === "ready") {
      return { type: "transition", execution: resumeTarget };
    }
    if (outcome.status === "failed") {
      return { type: "settle", outcome: "failed" };
    }
    return { type: "settle", outcome: "aborted" };
  }

  if (outcome.outcome === "unknown") {
    return {
      type: "observe",
      issue: "result_unknown",
      execution: resumeTarget,
    };
  }

  if (outcome.outcome === "store_inconsistent") {
    return {
      type: "observe",
      issue: "store_inconsistent",
      execution: resumeTarget,
    };
  }

  if (outcome.outcome === "retryable") {
    return {
      type: "keep_pending",
      execution: cancelTarget,
      retryAfterMs: outcome.retryAfterMs,
    };
  }

  return { type: "settle", outcome: "aborted" };
}
