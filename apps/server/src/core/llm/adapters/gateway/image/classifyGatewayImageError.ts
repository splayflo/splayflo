import { GatewayError } from "@ai-sdk/gateway";
import { APICallError, InvalidArgumentError } from "ai";
import type { ProviderDispatchFailure } from "@/core/llm/video/types";

/** Statuses that prove the request itself was refused before generation. */
const REJECTED_STATUSES: readonly number[] = [
  400, 401, 403, 404, 413, 415, 422, 429,
];

/**
 * `generateText` replaces a `GatewayAuthenticationError` with an error that
 * keeps only its name and drops the status (ai's `wrapGatewayError`):
 * "GatewayAuthenticationError" outside production, "GatewayError" in it.
 * Only the chat path goes through `generateText`.
 */
const AUTHENTICATION_WRAPPER_NAMES: readonly string[] = [
  "GatewayAuthenticationError",
  "GatewayError",
];

function byStatus(
  status: number | undefined,
  error: string
): ProviderDispatchFailure {
  if (status !== undefined && REJECTED_STATUSES.includes(status)) {
    return { ok: false, certainty: "rejected", status, error };
  }
  return {
    ok: false,
    certainty: "unknown",
    ...(status === undefined ? {} : { status }),
    error,
  };
}

/**
 * Decides by structure, never by message text. The gateway's models rethrow
 * every HTTP failure as a `GatewayError` subclass, which is not an
 * `APICallError`, so that check comes first; a gateway timeout is one with
 * status 408. Everything unrecognised, an abort included, is `unknown`: the
 * call may have been billed. `UnsupportedModelVersionError.isInstance` is not
 * used: it is `AISDKError.isInstance` and matches every AI SDK error.
 */
export function classifyGatewayImageError(
  error: unknown
): ProviderDispatchFailure {
  const message =
    error instanceof Error ? error.message : "Image generation failed";
  if (GatewayError.isInstance(error)) {
    return byStatus(error.statusCode, message);
  }
  if (APICallError.isInstance(error)) {
    return byStatus(error.statusCode, message);
  }
  if (
    error instanceof Error &&
    AUTHENTICATION_WRAPPER_NAMES.includes(error.name)
  ) {
    // An authentication failure: nothing was generated.
    return { ok: false, certainty: "rejected", error: message };
  }
  if (InvalidArgumentError.isInstance(error)) {
    // The SDK refused an argument; the call never left this process.
    return { ok: false, certainty: "rejected", error: message };
  }
  return { ok: false, certainty: "unknown", error: message };
}
