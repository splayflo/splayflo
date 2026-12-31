import type { UsageStatus } from "@/core/usage/types";
import type { VideoJobStatus } from "./types";

/** Rows are the reservations; a hold is written once and never renewed (I6). */
export const CAPACITY_HOLD_MS = 30 * 60 * 1000;
export const KIE_STATUS_UNAVAILABLE = "kie_status_unavailable";

export const MAX_CONCURRENT_VIDEO_JOBS = 3;

/** The largest run count a node offers, so one full image run is never refused. */
export const MAX_CONCURRENT_IMAGE_JOBS = 8;

/** Live 3D model jobs at once, counted on their own: a run bills $0.02 to $1.30 (an application choice, as video's). */
export const MAX_CONCURRENT_MODEL_JOBS = 3;

/** Audio has its own capacity pool, independent of video and 3D model jobs. */
export const MAX_CONCURRENT_AUDIO_JOBS = 3;

/** A terminal row stays addressable this long before GC may claim it. */
export const TERMINAL_ROW_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** OpenRouter may re-materialize this many times in total; each claim counts. */
export const OPENROUTER_MATERIALIZATION_ATTEMPTS = 5;

/** Gateway persists in-memory bytes at most this many times; it never re-generates. */
export const GATEWAY_MATERIALIZATION_ATTEMPTS = 3;

/** One materialization claim may hold ownership this long before the deadline fires. */
export const MATERIALIZATION_DEADLINE_MS = 10 * 60 * 1000;

/** One upstream status read the service makes may take this long before it answers `retryable`. */
export const UPSTREAM_STATUS_TIMEOUT_MS = 10_000;

export const MATERIALIZATION_BACKOFF_MS: readonly number[] = [
  1000, 4000, 16_000, 60_000,
];

/**
 * A dispatched job's status as its usage record says it. `unknown`: the host
 * may have billed. `queued` never reaches the sweep: a queued row has no
 * `dispatchedAt`.
 */
export const USAGE_STATUS_BY_JOB_STATUS = {
  running: "running",
  ready: "ok",
  failed: "failed",
  cancelled: "cancelled",
  result_unknown: "unknown",
  submission_unknown: "unknown",
} satisfies Record<Exclude<VideoJobStatus, "queued">, UsageStatus>;

/** The usage sweep runs at boot, then this often. */
export const JOB_USAGE_SWEEP_INTERVAL_MS = 60_000;
