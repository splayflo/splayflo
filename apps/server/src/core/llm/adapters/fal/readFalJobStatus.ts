import type { ProviderVideoStatusResult } from "@/core/llm/video/types";
import { readFalStatus } from "./readFalStatus";
import type { FalClientDeps } from "./types";

/** One status read, in the port's vocabulary. Shared by fal's image and video ports. */
export async function readFalJobStatus(
  deps: FalClientDeps,
  upstreamJobId: string,
  signal: AbortSignal
): Promise<ProviderVideoStatusResult> {
  const status = await readFalStatus(deps, upstreamJobId, signal);
  if (!status.ok) {
    return status;
  }
  if (status.state === "IN_QUEUE") {
    return { ok: true, status: "pending" };
  }
  if (status.state === "IN_PROGRESS") {
    return { ok: true, status: "running" };
  }
  if (status.state === "COMPLETED") {
    return status.error === undefined
      ? { ok: true, status: "ready" }
      : { ok: true, status: "failed", error: status.error };
  }
  return { ok: false, code: "retryable", error: "Invalid fal status" };
}
