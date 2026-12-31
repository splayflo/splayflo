import type { VideoSubmitResult } from "@splayflo/flow";
import { isAcceptedProvenance } from "@splayflo/wire";
import type { JobSubmitReply } from "./sendJobSubmit";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
}

function retryAfterMsOf(
  payload: Record<string, unknown>,
  retryAfter: string | null
): number | undefined {
  if (
    typeof payload.retryAfterMs === "number" &&
    Number.isFinite(payload.retryAfterMs)
  ) {
    return payload.retryAfterMs;
  }
  const seconds = retryAfter === null ? Number.NaN : Number(retryAfter);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

/**
 * Reads a job submit's reply into the outcome the coordinator acts on. Only a
 * typed `rejected` or `prevented` proves no job exists; every other failure
 * keeps the id addressable. A reply that is not one of the server's own —
 * a proxy's 413, a gateway's 502 — is told apart by its status alone.
 */
export function toSubmitResult(reply: JobSubmitReply): VideoSubmitResult {
  if (!reply.ok) {
    return {
      ok: false,
      code: "retryable",
      reason: "transport",
      error: reply.error,
    };
  }
  const parsed = parseJson(reply.text);
  const payload = isRecord(parsed) ? parsed : {};
  const serverError =
    typeof payload.error === "string" && payload.error !== ""
      ? payload.error
      : undefined;
  const error = serverError ?? `Submit failed (HTTP ${reply.status})`;

  if (
    reply.status >= 200 &&
    reply.status < 300 &&
    typeof payload.jobId === "string" &&
    payload.jobId !== ""
  ) {
    return {
      ok: true,
      jobId: payload.jobId,
      ...(isAcceptedProvenance(payload.accepted)
        ? { accepted: payload.accepted }
        : {}),
    };
  }
  if (payload.code === "prevented" || payload.code === "store_inconsistent") {
    return { ok: false, code: payload.code, error };
  }
  if (
    payload.code === "rejected" &&
    (payload.reason === "contract_changed" ||
      payload.reason === "invalid_request" ||
      payload.reason === "payload_too_large" ||
      payload.reason === "unsupported_media_type" ||
      payload.reason === "unprocessable")
  ) {
    return { ok: false, code: "rejected", reason: payload.reason, error };
  }
  const retryAfterMs = retryAfterMsOf(payload, reply.retryAfter);
  const withRetryAfter = retryAfterMs === undefined ? {} : { retryAfterMs };
  if (
    payload.code === "retryable" &&
    (payload.reason === "capacity" || payload.reason === "catalog_unavailable")
  ) {
    return {
      ok: false,
      code: "retryable",
      reason: payload.reason,
      error,
      ...withRetryAfter,
    };
  }
  if (reply.status === 429) {
    return {
      ok: false,
      code: "retryable",
      reason: "capacity",
      error,
      ...withRetryAfter,
    };
  }
  if (reply.status >= 400 && reply.status < 500) {
    return {
      ok: false,
      code: "http_error",
      status: reply.status,
      error: `${serverError ?? "Submit refused"} (HTTP ${reply.status})`,
    };
  }
  return {
    ok: false,
    code: "retryable",
    reason: "server",
    error,
    ...withRetryAfter,
  };
}
