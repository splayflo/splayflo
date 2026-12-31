import type {
  GenerationAudioTakeMedia,
  GenerationAudioTakeSet,
  SegmentCutoutMedia,
} from "@splayflo/sync";
import type {
  GenerationAction,
  GenerationBatchProgress,
  GenerationDiagnostic,
  GenerationRefusalReason,
  GenerationTarget,
} from "@splayflo/wire";
import type { SunoManifestIssue } from "@/core/llm/video/sunoAudioTakes";
import type { StoredMaskCandidates } from "@/domains/muse/service/maskCandidatesSchema";

export type GenerationOwner = { personId: string; world: string };
export type GenerationRecord = Readonly<Record<string, unknown>>;

export type GenerationBatchInput = GenerationOwner & {
  batchId: string;
  target: GenerationTarget;
  digest: string;
  schemaVersion: number;
  protocol: number;
  startedAt: number;
  timeZone: string;
};

export type GenerationAssetRole = "input" | "original" | "output" | "auxiliary";
export type GenerationAssetPin = { hash: string; role: GenerationAssetRole };

export type GenerationAcceptance = GenerationBatchInput & {
  runs: readonly {
    runId: string;
    launchIndex: number;
    submission: GenerationRecord;
    recipeVersion: number;
    recipe: GenerationRecord;
    acceptedProvenance: GenerationRecord;
    outputDecoder: GenerationRecord;
    mock: boolean;
  }[];
  pins: readonly GenerationAssetPin[];
};

export type GenerationRefusalReceipt = { receipt: string } & (
  | { reason: "node_busy"; activeBatchId: string }
  | {
      reason: Exclude<GenerationRefusalReason, "node_busy">;
      diagnostic?: GenerationDiagnostic;
    }
);

export type GenerationAdmission = { batchId: string } & (
  | { status: "accepted" | "prevented" }
  | ({ status: "refused" } & GenerationRefusalReceipt)
);

export type GenerationMediaResult = {
  kind: "media";
  hash: string;
  artifact?: { path: string; token: string; byteLength: number };
  descriptor?: GenerationRecord;
  candidates?: StoredMaskCandidates;
  segmentCutout?: SegmentCutoutMedia;
};

export type GenerationResult =
  | { kind: "text"; text: string }
  | GenerationMediaResult;

export type GenerationDeliveryReceipt =
  | { status: "delivered"; versionId: string; number: number }
  | { status: "discarded" | "empty" };

export type GenerationFinalization = {
  outcome: Extract<GenerationBatchProgress, { phase: "finalized" }>["outcome"];
  cursorRunId: string | null;
};

export type GenerationActionInput = {
  batchId: string;
  runId: string;
  commandId: string;
  action: GenerationAction | "handoff" | "cancel-upstream";
};

export type SunoRawAudioStage = {
  trackId: string;
  byteLength: number;
  sha256: string;
};

/** Only the server persists this state. URLs exist solely in the watcher lookup. */
export type SunoRunAudio = {
  taskId: string;
  deadlineAt: number;
  attempts: number;
  nextAttemptAt: number | null;
  downloadedBytes: number;
  settled: boolean;
  takeSet: GenerationAudioTakeSet | null;
  manifestIssues?: readonly SunoManifestIssue[];
  staged?: Readonly<Record<number, GenerationAudioTakeMedia>>;
  rawStaged?: Readonly<Record<number, SunoRawAudioStage>>;
  diagnostic?: string;
  attachmentPending?: true;
  attachmentBlocked?: "history_unreadable" | "result_unreadable";
  targetGone?: true;
};
