import type { MediaRef } from "@/assets/types";
import type { ImageWarning } from "@/nodes/llm/types";
import type { CancelLedgerAction } from "./cancelLedgerAction";
import type { ResultLedgerAction } from "./resultLedgerAction";
import type { StatusLedgerAction } from "./statusLedgerAction";
import type { MediaExecutionTarget, VideoObservingIssue } from "./types";

export type VideoLedgerAction =
  | StatusLedgerAction
  | ResultLedgerAction
  | CancelLedgerAction
  | {
      type: "settle";
      jobId: string;
      context: MediaExecutionTarget["context"];
      outcome: "ok" | "failed" | "aborted";
      error?: string;
    }
  | {
      type: "observe";
      jobId: string;
      context: MediaExecutionTarget["context"];
      issue: VideoObservingIssue;
      execution: Extract<MediaExecutionTarget, { kind: "resume" | "cancel" }>;
    }
  | {
      type: "transition";
      execution: MediaExecutionTarget;
    }
  | { type: "commit"; jobId: string; media: MediaRef; mock: boolean }
  | {
      type: "result_invalid";
      jobId: string;
      context: MediaExecutionTarget["context"];
      error: string;
    }
  | {
      /** The result is fine but could not be stored here; the server keeps it. */
      type: "result_unsaved";
      jobId: string;
      context: MediaExecutionTarget["context"];
      error: string;
    };

export type RunVideoIterationOutcome =
  | { kind: "done"; outcome: "ok" | "failed" | "aborted" | "unresolved" }
  | {
      kind: "retryable";
      execution: MediaExecutionTarget;
      retryAfterMs?: number;
    };

/**
 * What a run reports while it runs, for the node to show. Nothing here is
 * persisted. `connection` says whether the run is waiting on the network
 * (`reconnecting`) or on a free slot (`waiting_for_slot`); `ok` clears it.
 */
export type MediaJobNotice =
  | {
      type: "connection";
      jobId: string;
      state: "ok" | "reconnecting" | "waiting_for_slot";
    }
  | { type: "local_model_stop"; jobId: string }
  | { type: "catalog_unavailable"; jobId: string }
  | { type: "contract_changed"; jobId: string }
  | { type: "warnings"; jobId: string; warnings: readonly ImageWarning[] };
