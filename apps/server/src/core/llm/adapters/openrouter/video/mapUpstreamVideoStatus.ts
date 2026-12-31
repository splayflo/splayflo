import type { ProviderVideoStatusResult } from "@/core/llm/video/types";

type UpstreamStatus = Extract<
  ProviderVideoStatusResult,
  { ok: true }
>["status"];

const UPSTREAM: Record<string, UpstreamStatus> = {
  pending: "pending",
  queued: "pending",
  in_progress: "running",
  running: "running",
  processing: "running",
  succeeded: "ready",
  completed: "ready",
  ready: "ready",
  failed: "failed",
  error: "failed",
  cancelled: "cancelled",
  canceled: "cancelled",
  expired: "expired",
};

/** An unrecognized upstream status is retryable, never guessed to be ready. */
export function mapUpstreamVideoStatus(raw: string): UpstreamStatus | null {
  return UPSTREAM[raw] ?? null;
}
