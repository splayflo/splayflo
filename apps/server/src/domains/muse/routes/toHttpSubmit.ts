import { HTTP_STATUS } from "@/constants/status";
import type { VideoSubmitServiceOutcome } from "../service/types";

export type HttpSubmitResponse = {
  status: number;
  body: Record<string, unknown>;
  retryAfter?: number;
};

export function toHttpSubmit(
  outcome: VideoSubmitServiceOutcome
): HttpSubmitResponse {
  if (outcome.ok) {
    return {
      status:
        outcome.disposition === "created"
          ? HTTP_STATUS.ACCEPTED
          : HTTP_STATUS.OK,
      body: {
        jobId: outcome.jobId,
        ...(outcome.accepted === undefined
          ? {}
          : { accepted: outcome.accepted }),
      },
    };
  }
  if (outcome.code === "missing") {
    return {
      status: HTTP_STATUS.NOT_FOUND,
      body: { code: outcome.code, error: outcome.error },
    };
  }
  if (outcome.code === "prevented") {
    return {
      status: HTTP_STATUS.CONFLICT,
      body: { code: outcome.code, error: outcome.error },
    };
  }
  if (outcome.code === "store_inconsistent") {
    return {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      body: { code: outcome.code, error: outcome.error },
    };
  }
  if (outcome.code === "rejected") {
    const statusByReason = {
      contract_changed: HTTP_STATUS.CONFLICT,
      invalid_request: HTTP_STATUS.BAD_REQUEST,
      payload_too_large: HTTP_STATUS.PAYLOAD_TOO_LARGE,
      unsupported_media_type: HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
      unprocessable: HTTP_STATUS.UNPROCESSABLE_ENTITY,
    } satisfies Record<typeof outcome.reason, number>;
    return {
      status: statusByReason[outcome.reason],
      body: {
        code: outcome.code,
        reason: outcome.reason,
        error: outcome.error,
      },
    };
  }
  if (outcome.code === "retryable") {
    const status =
      outcome.reason === "capacity"
        ? HTTP_STATUS.TOO_MANY_REQUESTS
        : HTTP_STATUS.SERVICE_UNAVAILABLE;
    return {
      status,
      body: {
        code: outcome.code,
        reason: outcome.reason,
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
  return {
    status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    body: { code: outcome.code, error: outcome.error },
  };
}
