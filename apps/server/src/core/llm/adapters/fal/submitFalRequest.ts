import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { FAL_QUEUE_BASE_URL, FAL_REJECTED_SUBMIT_STATUSES } from "./constants";
import { describeFalError } from "./describeFalError";
import { falHeaders } from "./falHeaders";
import { isFalQueueUrl } from "./isFalQueueUrl";
import type { FalClientDeps } from "./types";

export async function submitFalRequest(
  deps: FalClientDeps,
  endpointId: string,
  input: Record<string, unknown>,
  signal: AbortSignal
): Promise<
  | { ok: true; responseUrl: string; statusUrl: string; requestId?: string }
  | {
      ok: false;
      certainty: "rejected" | "unknown";
      status?: number;
      error: string;
    }
> {
  let response: Response;
  try {
    response = await deps.fetchFn(`${FAL_QUEUE_BASE_URL}/${endpointId}`, {
      method: "POST",
      headers: falHeaders(deps.apiKey()),
      body: JSON.stringify(input),
      signal,
    });
  } catch (cause) {
    return { ok: false, certainty: "unknown", error: getErrorMessage(cause) };
  }

  if (!response.ok) {
    const reason = describeFalError(await response.text().catch(() => ""));
    return {
      ok: false,
      certainty: FAL_REJECTED_SUBMIT_STATUSES.includes(response.status)
        ? "rejected"
        : "unknown",
      status: response.status,
      error: reason ?? `fal submission failed (${response.status})`,
    };
  }

  const payload: unknown = await response.json().catch(() => undefined);
  if (
    !(
      isRecord(payload) &&
      typeof payload.response_url === "string" &&
      typeof payload.status_url === "string" &&
      isFalQueueUrl(payload.response_url) &&
      isFalQueueUrl(payload.status_url)
    )
  ) {
    return {
      ok: false,
      certainty: "unknown",
      error: "fal accepted the request but returned no usable queue URLs",
    };
  }
  return {
    ok: true,
    responseUrl: payload.response_url,
    statusUrl: payload.status_url,
    // fal names each request; a later phase can look its billed cost up by it.
    ...(typeof payload.request_id === "string"
      ? { requestId: payload.request_id }
      : {}),
  };
}
