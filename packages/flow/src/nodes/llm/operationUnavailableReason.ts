import type { ModelSummary } from "@splayflo/models";

const REASON_COPY = {
  "host-unconfigured": "Host not configured",
  "person-denied": "Not available for this account",
  "route-unavailable": "Route unavailable",
} as const;

/**
 * Why a row cannot run right now, or undefined when at least one approved
 * operation can. Availability is display only: it never approves or rescinds
 * an operation, and a row with no summaries (an offline or legacy row) is not
 * judged here.
 */
export function operationUnavailableReason(
  model: ModelSummary
): string | undefined {
  const summaries = model.operationSummaries ?? [];
  const first = summaries[0];
  if (!first) {
    return undefined;
  }
  let reason: keyof typeof REASON_COPY | undefined;
  for (const summary of summaries) {
    if (summary.availability.state === "available") {
      return undefined;
    }
    reason ??= summary.availability.reason;
  }
  return reason === undefined ? undefined : REASON_COPY[reason];
}
