import type { CameraKeyframe } from "@splayflo/models";
import type { MediaRef } from "@/assets/types";
import type { GenerationDraft } from "@/llmHistory/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type { LlmImageSettings, LlmVideoSettings } from "../types";

export type PersistedVideoSubmitInput = {
  version?: 1;
  model: string;
  prompt: string;
  /** Content-addressed; resolved to a data URL only at dispatch. */
  source?: MediaRef;
  /** Frozen with the batch, so a resubmit moves the camera the same way. */
  cameraTrajectory?: CameraKeyframe[];
  settings?: LlmVideoSettings;
  /**
   * The mock toggle at Run, so every resend asks for the same kind of answer.
   * Absent on a submit saved before it existed: the toggle is read then.
   */
  mock?: boolean;
};

export type PersistedImageSubmitInput = {
  version?: 1;
  model: string;
  prompt: string;
  /** The reference images, content-addressed and read from the store at submit. */
  sources: MediaRef[];
  settings?: LlmImageSettings;
  /** The mock toggle at Run. Absent: the toggle is read at submit. */
  mock?: boolean;
};

/** Either kind's frozen submit input; told apart by `sources`. */
export type PersistedMediaSubmitInput =
  | PersistedVideoSubmitInput
  | PersistedImageSubmitInput
  | PersistedOperationSubmit;

export type PersistedVideoContext = {
  batchId: string;
  launchIndex: number;
  total: number;
  /** Reconcile the retained final request against status before history append. */
  verifyAccepted?: true;
  /**
   * Optional only because `readVideoBatch` keeps every addressable job id and
   * `repairContext` cannot rebuild a lost draft. The batch plan always writes
   * both.
   */
  gen?: GenerationDraft;
  /**
   * Video: the batch start. Image: that run's first submit time, written with
   * the entry before the submit leaves.
   */
  startedAt?: number;
  timeZone?: string;
};

/**
 * Identity alone cannot recover the pending choice: the same id may still need
 * PUT, GET or DELETE, and guessing from "an id exists" is exactly how a
 * capacity 429 turns into a tombstone.
 */
export type JobExecutionTarget<TInput> =
  | {
      kind: "submit";
      jobId: string;
      input: TInput;
      context: PersistedVideoContext;
    }
  | { kind: "resume"; jobId: string; context: PersistedVideoContext }
  | { kind: "cancel"; jobId: string; context: PersistedVideoContext };

export type VideoExecutionTarget = JobExecutionTarget<
  PersistedVideoSubmitInput | PersistedOperationSubmit
>;
export type MediaExecutionTarget =
  JobExecutionTarget<PersistedMediaSubmitInput>;

export type VideoObservingIssue =
  | "submission_unknown"
  | "result_unknown"
  | "store_inconsistent"
  | "artifact_missing"
  | "artifact_blocked"
  | "result_invalid"
  | "fencing_missing";

export type PersistedJobEntry<TInput> =
  | { state: "pending"; execution: JobExecutionTarget<TInput> }
  | {
      state: "observing";
      execution: Extract<
        JobExecutionTarget<TInput>,
        { kind: "resume" | "cancel" }
      >;
      issue: VideoObservingIssue;
    }
  | {
      state: "settled";
      jobId: string;
      context: PersistedVideoContext;
      outcome: "ok" | "failed" | "aborted";
      /** Why a failed run failed, as the server or provider said it. */
      error?: string;
    };

export type PersistedVideoEntry = PersistedJobEntry<
  PersistedVideoSubmitInput | PersistedOperationSubmit
>;
export type PersistedMediaEntry = PersistedJobEntry<PersistedMediaSubmitInput>;

export type PersistedJobBatch<TInput> = {
  batchId: string;
  total: number;
  finalized: boolean;
  entries: PersistedJobEntry<TInput>[];
  /**
   * The device that drives the batch (sync spec §10). A batch with none
   * belongs to the device that holds it (one from before sync). Adoption's
   * move gives each batch that still holds entries, open or finalized, the
   * moving device's id (`prepareCanvasForAdoption`). Every ledger write
   * stamps it with `storage.deviceId()` (`useMediaJobBatch`'s
   * `persistBatch`).
   */
  deviceId?: string;
  /**
   * The driver's clock at its last write to the batch (sync spec §10),
   * stamped by every ledger write with the hook's `now`. Another device
   * compares it only with its own earlier readings, never with its clock.
   */
  drivenAt?: number;
};

export type PersistedVideoBatch = PersistedJobBatch<
  PersistedVideoSubmitInput | PersistedOperationSubmit
>;
export type PersistedImageBatch = PersistedJobBatch<
  PersistedImageSubmitInput | PersistedOperationSubmit
>;
export type PersistedMediaBatch = PersistedJobBatch<PersistedMediaSubmitInput>;
