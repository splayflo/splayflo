import type { VideoJobStatus, VideoStatusOutcome } from "../types";
import type { VideoExecutionTarget, VideoObservingIssue } from "./types";

export type StatusLedgerAction =
  | { type: "keep_pending"; fetchResult?: boolean; retryAfterMs?: number }
  | {
      type: "settle";
      outcome: "failed" | "aborted";
      fetchResult?: boolean;
      fence?: boolean;
    }
  | {
      type: "observe";
      issue: VideoObservingIssue;
      fetchResult?: boolean;
      retry?: boolean;
    }
  | { type: "fence_then_settle"; outcome: "aborted" };

type StatusLedgerOptions = {
  clientMinted: boolean;
};

const STORED_STATUSES: readonly VideoJobStatus[] = [
  "queued",
  "running",
  "ready",
  "failed",
  "cancelled",
  "submission_unknown",
  "result_unknown",
];

function isStoredStatus(value: string): value is VideoJobStatus {
  return STORED_STATUSES.some((status) => status === value);
}

export function statusLedgerAction(
  outcome: VideoStatusOutcome,
  _target: Extract<VideoExecutionTarget, { kind: "resume" }>,
  options: StatusLedgerOptions
): StatusLedgerAction {
  if (outcome.ok) {
    const status = outcome.status.status;
    if (status === "queued" || status === "running") {
      return { type: "keep_pending", fetchResult: false };
    }
    if (status === "ready") {
      // The server rings again once the file is saved.
      return outcome.status.saving === true
        ? { type: "keep_pending", fetchResult: false }
        : { type: "keep_pending", fetchResult: true };
    }
    if (status === "failed") {
      return { type: "settle", outcome: "failed", fetchResult: false };
    }
    if (status === "cancelled") {
      return { type: "settle", outcome: "aborted", fetchResult: false };
    }
    if (status === "submission_unknown" || status === "result_unknown") {
      return {
        type: "observe",
        issue: status,
        fetchResult: false,
      };
    }
    if (isStoredStatus(status)) {
      return { type: "keep_pending", fetchResult: false };
    }
    return { type: "keep_pending", fetchResult: false };
  }

  if (outcome.code === "missing") {
    if (options.clientMinted) {
      return { type: "fence_then_settle", outcome: "aborted" };
    }
    return { type: "settle", outcome: "aborted", fence: false };
  }

  if (outcome.code === "prevented") {
    return { type: "settle", outcome: "aborted", fence: false };
  }

  if (outcome.code === "store_inconsistent") {
    return {
      type: "observe",
      issue: "store_inconsistent",
      fetchResult: false,
      retry: false,
    };
  }

  if (outcome.code === "retryable") {
    return {
      type: "keep_pending",
      fetchResult: false,
      retryAfterMs: outcome.retryAfterMs,
    };
  }

  return { type: "keep_pending", fetchResult: false };
}
