import type { CatalogFetch } from "@/core/llm/types";
import type { LogLevel } from "@/core/logEvent";

export type FalSettings = Partial<{
  aspectRatio: string;
  imageSize: string;
  outputFormat: string;
  seed: number;
  duration: number;
  resolution: string;
  generateAudio: boolean;
  promptExpansionMode: string;
}>;

export type FalClientDeps = {
  fetchFn: CatalogFetch;
  apiKey: () => string;
  log?: FalLog;
};

export type FalStatus =
  | { ok: true; state: "IN_QUEUE" | "IN_PROGRESS" }
  | { ok: true; state: "COMPLETED"; error?: string }
  | { ok: false; code: "missing" | "retryable"; error: string };

export type FalLogEntry = {
  level: LogLevel;
  method: string;
  url: string;
  message: string;
  /** `process.hrtime.bigint()` when the logged operation began. */
  startedAt: bigint;
  /** HTTP status; 0 when the call produced no response. */
  status?: number;
  context?: Record<string, unknown>;
};

export type FalLog = (entry: FalLogEntry) => void;
