import { SEGMENT_IMAGE_INVALID_RESULT } from "@splayflo/wire";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { readBoundedResponse } from "@/utils/readBoundedResponse";
import { FAL_REFUSED_RESULT_STATUSES } from "./constants";
import { describeFalError } from "./describeFalError";
import { falHeaders } from "./falHeaders";
import { isFalQueueUrl } from "./isFalQueueUrl";
import type { FalClientDeps } from "./types";

// The queue can return the image inline. Allow one base64 result plus JSON metadata.
const RESULT_LIMIT = Math.ceil(MAX_GENERATED_MEDIA_BYTES / 3) * 4 + 1024 * 1024;
const ERROR_LIMIT = 4 * 1024 * 1024;

export async function readFalResult(
  deps: FalClientDeps,
  responseUrl: string,
  signal: AbortSignal,
  policy?: "segment-image"
): Promise<
  | { ok: true; output: Record<string, unknown> }
  | { ok: false; code: "missing" | "failed" | "retryable"; error: string }
> {
  if (!isFalQueueUrl(responseUrl)) {
    return { ok: false, code: "missing", error: "Not a fal queue URL" };
  }
  let response: Response;
  try {
    response = await deps.fetchFn(responseUrl, {
      headers: falHeaders(deps.apiKey()),
      redirect: "error",
      signal,
    });
  } catch (cause) {
    return { ok: false, code: "retryable", error: getErrorMessage(cause) };
  }
  if (response.status === 404) {
    response.body?.cancel().catch(() => undefined);
    return {
      ok: false,
      code: "missing",
      error: "fal has no result for this request",
    };
  }
  const limit = response.ok ? RESULT_LIMIT : ERROR_LIMIT;
  let bytes: Uint8Array | undefined;
  if (Number(response.headers.get("content-length")) > limit) {
    response.body?.cancel().catch(() => undefined);
  } else {
    bytes = await readBoundedResponse(response, limit, signal).catch(
      () => new Uint8Array()
    );
  }
  if (!response.ok) {
    const reason = describeFalError(new TextDecoder().decode(bytes));
    if (FAL_REFUSED_RESULT_STATUSES.includes(response.status)) {
      // The model refused the request: every later GET answers the same.
      const refused = `fal refused the job (${response.status})`;
      return {
        ok: false,
        code: "failed",
        error: reason === undefined ? refused : `${refused}: ${reason}`,
      };
    }
    return {
      ok: false,
      code: "retryable",
      error: reason ?? `fal result failed (${response.status})`,
    };
  }
  if (bytes === undefined) {
    return {
      ok: false,
      code: "failed",
      error:
        policy === "segment-image"
          ? SEGMENT_IMAGE_INVALID_RESULT
          : "fal result exceeded the response byte limit",
    };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // Preserve the existing retry and segmentation behavior for unreadable results.
  }
  return isRecord(payload)
    ? { ok: true, output: payload }
    : {
        ok: false,
        code: policy === "segment-image" ? "failed" : "retryable",
        error:
          policy === "segment-image"
            ? SEGMENT_IMAGE_INVALID_RESULT
            : "fal returned an unreadable result",
      };
}
