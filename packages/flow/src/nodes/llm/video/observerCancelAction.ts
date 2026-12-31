import type { VideoCancelOutcome } from "../types";
import type { VideoObservingIssue } from "./types";

export type ObserverCancelAction =
  | { type: "remove_observer" }
  | { type: "keep_observing_cancel"; issue: "fencing_missing" }
  | { type: "switch_to_resume" }
  | { type: "terminal"; outcome: "failed" | "aborted" }
  | { type: "switch_unknown"; issue: VideoObservingIssue }
  | { type: "retry_backoff"; retryAfterMs?: number };

export function observerCancelAction(
  outcome: VideoCancelOutcome,
  options: { clientMinted: boolean }
): ObserverCancelAction {
  if (
    outcome.outcome === "cancelled" ||
    outcome.outcome === "prevented" ||
    outcome.outcome === "abandoned"
  ) {
    return { type: "remove_observer" };
  }

  if (outcome.outcome === "missing") {
    if (options.clientMinted) {
      return { type: "keep_observing_cancel", issue: "fencing_missing" };
    }
    return { type: "remove_observer" };
  }

  if (outcome.outcome === "already_terminal") {
    if (outcome.status === "ready") {
      return { type: "switch_to_resume" };
    }
    return {
      type: "terminal",
      outcome: outcome.status === "failed" ? "failed" : "aborted",
    };
  }

  if (outcome.outcome === "unknown") {
    return { type: "switch_unknown", issue: "result_unknown" };
  }

  if (outcome.outcome === "store_inconsistent") {
    return { type: "switch_unknown", issue: "store_inconsistent" };
  }

  if (outcome.outcome === "retryable") {
    return { type: "retry_backoff", retryAfterMs: outcome.retryAfterMs };
  }

  return { type: "remove_observer" };
}
