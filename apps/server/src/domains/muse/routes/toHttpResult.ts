import { HTTP_STATUS } from "@/constants/status";
import type { VideoResultOutcome } from "../service/types";

export type HttpResultResponse =
  | {
      kind: "json";
      status: number;
      body: Record<string, unknown>;
      retryAfter?: number;
    }
  | {
      kind: "blob";
      status: number;
      path: string;
      byteLength: number;
      mediaType: string;
      mock: boolean;
    };

export function toHttpResult(outcome: VideoResultOutcome): HttpResultResponse {
  if (outcome.ok) {
    return {
      kind: "blob",
      status: HTTP_STATUS.OK,
      path: outcome.path,
      byteLength: outcome.byteLength,
      mediaType: outcome.mediaType,
      mock: outcome.provider === "mock",
    };
  }
  if (outcome.code === "retryable") {
    return {
      kind: "json",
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
  if (outcome.code === "not_ready") {
    return {
      kind: "json",
      status: HTTP_STATUS.CONFLICT,
      body: {
        code: outcome.code,
        status: outcome.status,
        error: outcome.error,
        ...(outcome.retryAfterMs === undefined
          ? {}
          : { retryAfterMs: outcome.retryAfterMs }),
      },
    };
  }
  const statusByCode = {
    job_missing: HTTP_STATUS.NOT_FOUND,
    prevented: HTTP_STATUS.CONFLICT,
    store_inconsistent: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    artifact_missing: HTTP_STATUS.GONE,
    artifact_blocked: HTTP_STATUS.CONFLICT,
  } satisfies Record<
    Exclude<
      VideoResultOutcome,
      { ok: true } | { code: "not_ready" | "retryable" }
    >["code"],
    number
  >;
  return {
    kind: "json",
    status: statusByCode[outcome.code],
    body: { code: outcome.code, error: outcome.error },
  };
}
