import type { VideoResultOutcome } from "../types";
import type { VideoObservingIssue } from "./types";

export type ResultLedgerAction =
  | { type: "keep_pending"; retryAfterMs?: number }
  | { type: "settle"; outcome: "aborted"; fence?: boolean }
  | { type: "observe"; issue: VideoObservingIssue }
  | { type: "fence_then_settle"; outcome: "aborted" }
  | { type: "commit" };

type ResultLedgerOptions = {
  clientMinted: boolean;
};

export function resultLedgerAction(
  outcome: VideoResultOutcome,
  options: ResultLedgerOptions
): ResultLedgerAction {
  if (outcome.ok) {
    return { type: "commit" };
  }

  if (outcome.code === "job_missing") {
    if (options.clientMinted) {
      return { type: "fence_then_settle", outcome: "aborted" };
    }
    return { type: "settle", outcome: "aborted", fence: false };
  }

  if (outcome.code === "prevented") {
    return { type: "settle", outcome: "aborted", fence: false };
  }

  if (outcome.code === "store_inconsistent") {
    return { type: "observe", issue: "store_inconsistent" };
  }

  if (outcome.code === "not_ready") {
    return { type: "keep_pending", retryAfterMs: outcome.retryAfterMs };
  }

  if (outcome.code === "retryable") {
    return { type: "keep_pending", retryAfterMs: outcome.retryAfterMs };
  }

  if (outcome.code === "artifact_missing") {
    return { type: "observe", issue: "artifact_missing" };
  }

  if (outcome.code === "artifact_blocked") {
    return { type: "observe", issue: "artifact_blocked" };
  }

  return { type: "keep_pending" };
}
