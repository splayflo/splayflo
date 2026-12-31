import { falHeaders } from "./falHeaders";
import { isFalQueueUrl } from "./isFalQueueUrl";
import type { FalClientDeps } from "./types";

/**
 * Asks fal to cancel a queued request. Returns the HTTP status fal answered,
 * which decides whether the cancel was accepted (2xx), or `null` when the id
 * is not a fal queue URL and nothing was sent.
 */
export async function cancelFalRequest(
  deps: FalClientDeps,
  responseUrl: string,
  signal: AbortSignal
): Promise<number | null> {
  if (!isFalQueueUrl(responseUrl)) {
    return null;
  }
  const response = await deps.fetchFn(`${responseUrl}/cancel`, {
    method: "PUT",
    headers: falHeaders(deps.apiKey()),
    signal,
  });
  return response.status;
}
