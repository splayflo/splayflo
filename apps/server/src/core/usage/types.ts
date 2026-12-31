import type { ProviderId } from "@/core/llm/provider";

/** The app a generation came from (`appFromOrigin`). */
export type UsageApp = "muse" | "script" | "other";

/** What kind of call a usage record counts. */
export type UsageKind =
  | "text"
  | "stream"
  | "name"
  | "image"
  | "audio"
  | "video"
  | "model";

/** A usage record's status; `running` is a job the host may still bill. */
export type UsageStatus = "running" | "ok" | "failed" | "cancelled" | "unknown";

/** One `usage_records` row, without its id. */
export type UsageRecordInput = {
  personId: string;
  app: UsageApp;
  kind: UsageKind;
  /** As the request or the job row names it. */
  model: string;
  /** The resolved provider id. */
  host: ProviderId;
  mock: boolean;
  status: UsageStatus;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  /** USD the host reported; null means unknown. Only mock runs cost 0. */
  costUsd: number | null;
  /** The host's own id for the call. */
  hostRequestId: string | null;
  /** Image and video runs only; one record per job. */
  jobId: string | null;
  durationMs: number | null;
  /** Milliseconds. */
  createdAt: number;
};
