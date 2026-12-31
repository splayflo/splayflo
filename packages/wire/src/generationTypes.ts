import type { GENERATION_OUTBOX_CAPABILITY } from "./generationProtocol";
import type {
  ResolvedSetting,
  SubmissionManifest,
} from "./operationSubmission";

export type NodeIncarnation = { client: number; clock: number };
export type GenerationKind = SubmissionManifest["outputModality"];
export type GenerationExecution =
  | "waiting"
  | "executing"
  | "succeeded"
  | "failed"
  | "canceled"
  | "submission_unknown"
  | "result_unknown";
export type GenerationOutput =
  | "pending"
  | "storing"
  | "ready"
  | "blocked"
  | "invalid"
  | "missing";
export type GenerationDelivery =
  | "pending"
  | "blocked"
  | "delivered"
  | "empty"
  | "discarded"
  | "target_gone";
export type GenerationAction = "check" | "retry-result" | "dismiss";

type GenerationInputRefBase = {
  assetId: string;
  mime: string;
  size: number;
  name: string;
};

type Dimensions = { width: number; height: number };
export type GenerationInputRef = GenerationInputRefBase &
  (
    | ({ kind: "image" } & Dimensions)
    | ({ kind: "video"; durationMs: number } & Dimensions)
    | { kind: "audio"; durationMs: number }
    | { kind: "model" }
  );

/** Display metadata only. Admission supplies accepted provenance. */
export type GenerationSequenceTag = {
  kind: "prompt" | "pair";
  key: string;
  label: string;
  order: number;
  take?: number;
};

export type GenerationWireDraft = {
  modality: GenerationKind;
  modelRef: string;
  modelName: string;
  operation: string;
  sequence?: GenerationSequenceTag;
  endpoint?: string;
  settings: Readonly<Record<string, string | number | boolean>>;
  operationSettings?: readonly ResolvedSetting[];
  inputAssetIds?: readonly string[];
  inputMedia?: readonly GenerationInputRef[];
  request?: {
    version: 2;
    manifest: SubmissionManifest;
    assets: readonly { fileIndex: number; ref: GenerationInputRef }[];
  };
};

export type GenerationTarget = {
  canvasId: string;
  nodeId: string;
  incarnation: NodeIncarnation;
  kind: GenerationKind;
};

export type GenerationChild = {
  runId: string;
  launchIndex: number;
  submission: SubmissionManifest;
  assets: Readonly<Record<string, string>>;
  gen: GenerationWireDraft;
  originals: readonly string[];
  requirements: { outputMime?: string };
};

export type GenerationPut = GenerationTarget & {
  version: 1;
  batchId: string;
  firstAttemptStoreId: string;
  startedAt: number;
  /** The initiating device's captured zone, with its original spelling. */
  timeZone: string;
  children: readonly GenerationChild[];
};

export type GenerationStop = { version: 1; runIds: readonly string[] };
export type GenerationActionCommand = {
  commandId: string;
  runId: string;
  action: GenerationAction;
};

export type GenerationCapability = {
  protocol: 1;
  mode: "bridge" | "server";
  /** Once raised, the store requires this protocol even in bridge mode. */
  minimumMutationProtocol?: 1;
  /** The generation mutation routes require this capability in this world. */
  minimumOutboxCapability?: typeof GENERATION_OUTBOX_CAPABILITY;
};
export type GenerationStreamOpen = {
  world: string;
  storeId: string;
  generation?: GenerationCapability;
};

/** The stream rings for a revision. Its authenticated GET supplies the resource. */
export type GenerationEvent = { batchId: string; revision: number };

export type GenerationHistoryIdentity = { versionId: string; number: number };
/** A resolved notice records eventual delivery of an attention result. */
export type GenerationNotice = "none" | "open" | "dismissed" | "resolved";
export type GenerationRunView = {
  runId: string;
  launchIndex: number;
  execution: GenerationExecution;
  output: GenerationOutput;
  delivery: GenerationDelivery;
  notice: GenerationNotice;
  history?: GenerationHistoryIdentity;
  resultHash?: string;
  diagnostic?: string;
};

/** Each child contributes to exactly one count. Dismissal preserves its outcome. */
export type GenerationBatchCounts = {
  pending: number;
  delivered: number;
  empty: number;
  failed: number;
  canceled: number;
  attention: number;
};

export type GenerationBatchProgress =
  | { phase: "queued" | "running" | "stopping"; outcome?: never }
  | {
      phase: "finalized";
      outcome: "complete" | "partial" | "failed" | "canceled" | "attention";
      /** Absent on projections written before cursor receipts were exposed. */
      cursor?: { runId: string; finalizedAt: number } | null;
      /** A previously persisted Stop still applies after finalization. */
      stopped?: true;
    };

export type GenerationTextSnapshot = {
  batchId: string;
  runId: string;
  epoch: string;
  sequence: number;
  text: string;
  reasoning: string;
  execution: GenerationExecution;
  history?: GenerationHistoryIdentity;
};

export type GenerationTextEvent = {
  batchId: string;
  runId: string;
  epoch: string;
  sequence: number;
  channel: "text" | "reasoning";
  offset: number;
  delta: string;
};

export type GenerationRefusalReason =
  | "node_busy"
  | "target_missing"
  | "target_changed"
  | "history_unreadable"
  | "contract_changed"
  | "invalid_submission"
  | "access_refused";

type AcknowledgedBatch = { batchId: string; revision: number };
type GenerationBatchObservation = AcknowledgedBatch & {
  target: GenerationTarget;
  digest: string;
  acceptedAt: number;
  runs: readonly GenerationRunView[];
  progress: GenerationBatchProgress;
  counts: GenerationBatchCounts;
};
export type GenerationAccepted = GenerationBatchObservation & {
  acceptedStoreId: string;
};
export type LegacyGenerationObservation = GenerationBatchObservation & {
  recovery: "legacy_handoff";
};
export type GenerationRecovery =
  | (GenerationBatchObservation & {
      recovery: "accepted_store_identity_unusable";
    })
  | LegacyGenerationObservation;
export type KnownGenerationObservation =
  | GenerationAccepted
  | LegacyGenerationObservation;
export type GenerationPrevented = AcknowledgedBatch & {
  runIds: readonly string[];
};
export type GenerationRefused = AcknowledgedBatch & {
  target: GenerationTarget;
  digest: string;
  receipt: string;
} & (
    | { reason: "node_busy"; activeBatchId: string }
    | {
        reason: Exclude<GenerationRefusalReason, "node_busy">;
        activeBatchId?: never;
      }
  );

export type GenerationAckExpectation = {
  batchId: string;
  firstAttemptStoreId: string;
  runIds: readonly string[];
  digest: string;
  target: GenerationTarget;
};

/** Recovery observes stored work without confirming an immutable attempt. */
export type GenerationAck =
  | ({ status: "accepted" } & GenerationAccepted)
  | ({ status: "prevented" } & GenerationPrevented)
  | ({ status: "refused" } & GenerationRefused)
  | ({ status: "existing"; outcome: "accepted" } & GenerationAccepted)
  | ({ status: "existing"; outcome: "recovery" } & GenerationRecovery)
  | ({ status: "existing"; outcome: "prevented" } & GenerationPrevented)
  | ({ status: "existing"; outcome: "refused" } & GenerationRefused);
