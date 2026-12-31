import { isRecord } from "@/types/typeguards";
import { falHeaders } from "./falHeaders";
import { isFalQueueUrl } from "./isFalQueueUrl";
import type { FalClientDeps } from "./types";

export type MeshyCancelResult =
  | "confirmed"
  | "requested"
  | "negative"
  | "unknown";

export async function cancelMeshyRequest(
  deps: FalClientDeps,
  responseUrl: string,
  signal: AbortSignal
): Promise<MeshyCancelResult> {
  if (!isFalQueueUrl(responseUrl)) {
    return "unknown";
  }
  try {
    const response = await deps.fetchFn(`${responseUrl}/cancel`, {
      method: "PUT",
      headers: falHeaders(deps.apiKey()),
      signal,
    });
    if (response.status === 404 || response.status === 410) {
      return "negative";
    }
    const body: unknown = await response.json().catch(() => undefined);
    if (!isRecord(body)) {
      return "unknown";
    }
    if (response.status === 200) {
      if (body.success === false) {
        return "negative";
      }
      if (body.status === "OK" || body.success === true) {
        return "confirmed";
      }
    }
    if (response.status === 202 && body.status === "CANCELLATION_REQUESTED") {
      return "requested";
    }
    if (
      (response.status === 400 || response.status === 409) &&
      (body.status === "ALREADY_COMPLETED" ||
        body.status === "COMPLETED" ||
        body.status === "NOT_FOUND")
    ) {
      return "negative";
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}
