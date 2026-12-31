import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { falHeaders } from "./falHeaders";
import { isFalQueueUrl } from "./isFalQueueUrl";
import type { FalClientDeps, FalStatus } from "./types";

export async function readFalStatus(
  deps: FalClientDeps,
  responseUrl: string,
  signal: AbortSignal
): Promise<FalStatus> {
  if (!isFalQueueUrl(responseUrl)) {
    return { ok: false, code: "missing", error: "Not a fal queue URL" };
  }
  let response: Response;
  try {
    response = await deps.fetchFn(`${responseUrl}/status`, {
      headers: falHeaders(deps.apiKey()),
      signal,
    });
  } catch (cause) {
    return { ok: false, code: "retryable", error: getErrorMessage(cause) };
  }
  if (response.status === 404) {
    return { ok: false, code: "missing", error: "fal has no such request" };
  }
  if (!response.ok) {
    return {
      ok: false,
      code: "retryable",
      error: `fal status failed (${response.status})`,
    };
  }
  const payload: unknown = await response.json().catch(() => undefined);
  const state = isRecord(payload) ? payload.status : undefined;
  if (state === "IN_QUEUE" || state === "IN_PROGRESS") {
    return { ok: true, state };
  }
  if (state === "COMPLETED") {
    const error =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : undefined;
    return error === undefined
      ? { ok: true, state }
      : { ok: true, state, error };
  }
  return {
    ok: false,
    code: "retryable",
    error: `Unrecognized fal status: ${typeof state === "string" ? state : "(none)"}`,
  };
}
