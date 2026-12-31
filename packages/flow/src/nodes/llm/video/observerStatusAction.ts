import type { VideoStatusOutcome } from "../types";
import type { VideoObservingIssue } from "./types";

export type ObserverStatusAction =
  | { type: "keep_observing"; scheduleCheck: true }
  | { type: "commit_ready" }
  | { type: "remove_observer" }
  | { type: "fence_cancel"; issue: "fencing_missing" }
  | { type: "terminal"; outcome: "failed" | "aborted"; error?: string }
  | { type: "retry_backoff"; retryAfterMs?: number }
  | { type: "update_issue"; issue: VideoObservingIssue };

export function observerStatusAction(
  outcome: VideoStatusOutcome,
  options: { clientMinted: boolean }
): ObserverStatusAction {
  if (outcome.ok) {
    const status = outcome.status.status;
    if (status === "submission_unknown" || status === "result_unknown") {
      return { type: "keep_observing", scheduleCheck: true };
    }
    if (status === "ready") {
      return outcome.status.saving === true
        ? { type: "keep_observing", scheduleCheck: true }
        : { type: "commit_ready" };
    }
    if (status === "failed") {
      const error = outcome.status.error;
      return error === undefined
        ? { type: "terminal", outcome: "failed" }
        : { type: "terminal", outcome: "failed", error };
    }
    if (status === "cancelled") {
      return { type: "terminal", outcome: "aborted" };
    }
    return { type: "keep_observing", scheduleCheck: true };
  }

  if (outcome.code === "prevented") {
    return { type: "remove_observer" };
  }

  if (outcome.code === "missing") {
    if (options.clientMinted) {
      return { type: "fence_cancel", issue: "fencing_missing" };
    }
    return { type: "remove_observer" };
  }

  if (outcome.code === "store_inconsistent") {
    return { type: "update_issue", issue: "store_inconsistent" };
  }

  if (outcome.code === "retryable") {
    return { type: "retry_backoff", retryAfterMs: outcome.retryAfterMs };
  }

  return { type: "keep_observing", scheduleCheck: true };
}
