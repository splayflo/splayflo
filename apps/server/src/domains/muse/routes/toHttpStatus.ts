import { HTTP_STATUS } from "@/constants/status";
import type { VideoStatusOutcome } from "../service/types";

export type HttpStatusResponse = {
  status: number;
  body: Record<string, unknown>;
  retryAfter?: number;
};

export function toHttpStatus(outcome: VideoStatusOutcome): HttpStatusResponse {
  if (outcome.ok) {
    return { status: HTTP_STATUS.OK, body: outcome.status };
  }
  if (outcome.code === "retryable") {
    return {
      status: HTTP_STATUS.SERVICE_UNAVAILABLE,
      body: {
        code: outcome.code,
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
  const statusByCode = {
    missing: HTTP_STATUS.NOT_FOUND,
    prevented: HTTP_STATUS.CONFLICT,
    store_inconsistent: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  } satisfies Record<
    Exclude<VideoStatusOutcome, { ok: true } | { code: "retryable" }>["code"],
    number
  >;
  return {
    status: statusByCode[outcome.code],
    body: { code: outcome.code, error: outcome.error },
  };
}
