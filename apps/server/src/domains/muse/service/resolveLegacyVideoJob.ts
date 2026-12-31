import type { Database } from "bun:sqlite";
import type { LlmVideoProvider } from "@/core/llm/video/types";
import { adoptLegacyVideoJob } from "../store/sql/adoptLegacyVideoJob";
import type { VideoJobRow, VideoJobStatus } from "../store/types";
import { readUpstreamStatus } from "./readUpstreamStatus";

export type ResolveLegacyResult =
  | { kind: "row"; row: VideoJobRow }
  | { kind: "missing" }
  | { kind: "prevented" }
  | { kind: "store_inconsistent" }
  | { kind: "retryable"; error: string; retryAfterMs?: number };

const TERMINAL: readonly VideoJobStatus[] = ["ready", "failed", "cancelled"];

/**
 * Only ever called for an unprefixed id. Legacy video ids always resolve
 * through OpenRouter regardless of the active provider, because today's routes
 * created OpenRouter ids even under Gateway.
 */
export async function resolveLegacyVideoJob(deps: {
  sqlite: Database;
  jobId: string;
  port: LlmVideoProvider;
  now: () => number;
  bootToken: string;
  holdMs: number;
  ttlMs: number;
  /** Bound on the upstream status read; running out answers `retryable`. */
  statusTimeoutMs: number;
}): Promise<ResolveLegacyResult> {
  if (deps.port.kind !== "remote") {
    return { kind: "missing" };
  }
  const upstream = await readUpstreamStatus(
    deps.port,
    deps.jobId,
    deps.statusTimeoutMs
  );
  if (!upstream.ok) {
    return upstream.code === "missing"
      ? { kind: "missing" }
      : {
          kind: "retryable",
          error: upstream.error,
          ...(upstream.retryAfterMs === undefined
            ? {}
            : { retryAfterMs: upstream.retryAfterMs }),
        };
  }

  const status: VideoJobStatus =
    upstream.status === "pending" || upstream.status === "running"
      ? "running"
      : upstream.status === "expired"
        ? "failed"
        : upstream.status;

  const adopted = adoptLegacyVideoJob(deps.sqlite, {
    jobId: deps.jobId,
    status,
    terminal: TERMINAL.includes(status),
    ...(upstream.error === undefined ? {} : { error: upstream.error }),
    now: deps.now(),
    bootToken: deps.bootToken,
    holdMs: deps.holdMs,
    ttlMs: deps.ttlMs,
  });

  if (adopted.outcome === "prevented") {
    return { kind: "prevented" };
  }
  if (adopted.outcome === "store_inconsistent") {
    return { kind: "store_inconsistent" };
  }
  return { kind: "row", row: adopted.row };
}
