import { HTTP_STATUS } from "@/constants/status";
import type { VideoCancelOutcome } from "../service/types";

export type HttpCancelResponse = {
  status: number;
  body: Record<string, unknown>;
  retryAfter?: number;
};

export function toHttpCancel(outcome: VideoCancelOutcome): HttpCancelResponse {
  if (
    outcome.outcome === "cancelled" ||
    outcome.outcome === "abandoned" ||
    outcome.outcome === "unknown"
  ) {
    return {
      status: HTTP_STATUS.OK,
      body: { outcome: outcome.outcome },
    };
  }
  if (outcome.outcome === "retryable") {
    return {
      status: HTTP_STATUS.SERVICE_UNAVAILABLE,
      body: {
        outcome: outcome.outcome,
        error: outcome.error,
        ...(outcome.retryAfterMs === undefined
          ? {}
          : { retryAfterMs: outcome.retryAfterMs }),
      },
      ...(outcome.retryAfterMs === undefined
        ? {}
        : { retryAfter: Math.ceil(outcome.retryAfterMs / 1000) }),
    };
  }
  if (outcome.outcome === "store_inconsistent") {
    return {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      body: { outcome: outcome.outcome },
    };
  }
  if (outcome.outcome === "already_terminal") {
    return {
      status: HTTP_STATUS.CONFLICT,
      body: { outcome: outcome.outcome, status: outcome.status },
    };
  }
  const statusByOutcome = {
    prevented: HTTP_STATUS.CONFLICT,
    missing: HTTP_STATUS.NOT_FOUND,
  } satisfies Record<"prevented" | "missing", number>;
  return {
    status: statusByOutcome[outcome.outcome],
    body: { outcome: outcome.outcome },
  };
}
