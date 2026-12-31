import { GatewayError } from "@ai-sdk/gateway";
import {
  AISDKError,
  APICallError,
  InvalidArgumentError,
  InvalidPromptError,
  NoVideoGeneratedError,
  RetryError,
} from "ai";
import type { ProviderDispatchFailure } from "@/core/llm/video/types";
import { GatewayVideoDownloadError } from "./GatewayVideoDownloadError";

/** Statuses that prove the request itself was refused before generation. */
const REJECTED_STATUSES: readonly number[] = [
  400, 401, 403, 404, 413, 415, 422, 429,
];

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function byStatus(
  status: number | undefined,
  error: unknown,
  fallback: string
): ProviderDispatchFailure {
  if (status !== undefined && REJECTED_STATUSES.includes(status)) {
    return {
      ok: false,
      certainty: "rejected",
      status,
      error: message(error, fallback),
    };
  }
  return {
    ok: false,
    certainty: "unknown",
    ...(status === undefined ? {} : { status }),
    error: message(error, fallback),
  };
}

/**
 * Certainty is decided structurally — by walking known wrappers with their
 * static `isInstance` guards — never by matching strings. A misleading message
 * on a 500 must not turn a possibly-billed call into "nothing happened".
 */
export function classifyGatewayVideoError(
  error: unknown
): ProviderDispatchFailure {
  const fallback = "Video generation failed";

  // Our own download wrapper wins: a video reference already existed.
  if (GatewayVideoDownloadError.isInstance(error)) {
    return { ok: false, certainty: "unknown", error: message(error, fallback) };
  }

  if (NoVideoGeneratedError.isInstance(error)) {
    return { ok: false, certainty: "unknown", error: message(error, fallback) };
  }

  if (RetryError.isInstance(error)) {
    return { ok: false, certainty: "unknown", error: message(error, fallback) };
  }

  if (
    InvalidArgumentError.isInstance(error) ||
    InvalidPromptError.isInstance(error)
  ) {
    // Local argument or prompt validation: the call never left this process.
    return {
      ok: false,
      certainty: "rejected",
      error: message(error, fallback),
    };
  }

  // Gateway models rethrow every HTTP failure as a GatewayError, which is not
  // an APICallError. A timeout arrives as one with status 408.
  if (GatewayError.isInstance(error)) {
    return byStatus(error.statusCode, error, fallback);
  }

  if (APICallError.isInstance(error)) {
    return byStatus(error.statusCode, error, fallback);
  }

  // `UnsupportedModelVersionError` has no marker of its own: its inherited
  // `isInstance` is true for every AI SDK error. Its name is its own.
  if (
    AISDKError.isInstance(error) &&
    error.name === "AI_UnsupportedModelVersionError"
  ) {
    return {
      ok: false,
      certainty: "rejected",
      error: message(error, fallback),
    };
  }

  return { ok: false, certainty: "unknown", error: message(error, fallback) };
}
