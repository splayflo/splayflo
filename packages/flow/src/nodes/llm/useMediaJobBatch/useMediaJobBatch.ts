import type { CameraKeyframe } from "@splayflo/models";
import { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";
import { llmMockEnabled } from "@splayflo/uikit";
import {
  type GenerationKind,
  isClientJobId,
  MAX_REQUEST_BODY_BYTES,
  mintImageJobId,
  mintVideoJobId,
} from "@splayflo/wire";
import * as React from "react";
import type { MediaRef } from "@/assets/types";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import {
  CANVAS_UPDATING,
  type FinishCanvasActivity,
} from "@/editor/createLeavePreparation";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
  useStrictNodeDataWrite,
} from "@/editor/FlowPersistenceContext";
import { withDocumentValues } from "@/editor/withDocumentValues/withDocumentValues";
import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
  GenerationDraft,
} from "@/llmHistory/types";
import type { GenerationRunOutcome } from "@/nodes/llm/generation/createGenerationController";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import {
  type RunTicket,
  useServerGeneration,
} from "@/nodes/llm/generation/useServerGeneration";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { randomSeed } from "@/nodes/llm/randomSeed";
import { replacementResultMime } from "@/nodes/replace/replacementResultMime";
import type { MediaSequenceChild } from "@/nodes/sequences/types";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import {
  type LlmBatchProgress,
  recordLlmBatchSettle,
} from "@/stores/flowLlmBatchProgress";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $modelCatalogRefresh } from "@/stores/modelCatalog";
import { commitMediaBlob } from "../commitMediaBlob";
import {
  LLM_RUN_CONCURRENCY,
  MEDIA_JOB_TITLES,
  MEDIA_JOB_WORDS,
  MEDIA_RUN_BLOCKING_ISSUES,
  MOCK_MODE_CHANGED,
  OPEN_BATCH_ERROR,
  READ_ONLY_CANVAS_ERROR,
} from "../constants";
import { reconcileRetainedSubmission } from "../reconcileRetainedSubmission";
import { requestBodyTooLarge } from "../requestBodyTooLarge";
import { requestBodyTooLargeError } from "../requestBodyTooLargeError";
import { type RunLlmBatchOutcome, runLlmBatch } from "../runLlmBatch";
import { runMediaJobIteration } from "../runMediaJobIteration";
import { saveFailureMessage } from "../saveFailureMessage";
import type {
  ImageWarning,
  JobChangeMark,
  LlmImageSettings,
  LlmVideoSettings,
  MediaJobAdapter,
  MediaJobModality,
  VideoJobPhase,
} from "../types";
import {
  DRIVER_HEARTBEAT_MS,
  LEDGER_DATA_KEYS,
  OBSERVER_CHECK_DELAY_MS,
} from "../video/constants";
import {
  type DrivenBatchVerdict,
  drivenBatchVerdict,
} from "../video/drivenBatchVerdict";
import { isOwnBatch } from "../video/isOwnBatch";
import type { MediaJobNotice, VideoLedgerAction } from "../video/ledgerTypes";
import { mintJobId } from "../video/mintJobId";
import { observerCancelAction } from "../video/observerCancelAction";
import { observerStatusAction } from "../video/observerStatusAction";
import { readAudioBatch } from "../video/readAudioBatch";
import { readImageBatch } from "../video/readImageBatch";
import { readModelBatch } from "../video/readModelBatch";
import { readVideoBatch } from "../video/readVideoBatch";
import { resultLedgerAction } from "../video/resultLedgerAction";
import type {
  PersistedMediaBatch,
  PersistedMediaEntry,
  PersistedVideoContext,
  VideoObservingIssue,
} from "../video/types";
import { checkLocalSequenceAssets } from "./checkLocalSequenceAssets";
import { prepareMediaSequence } from "./prepareMediaSequence";
import { type TakeOverWatch, useTakeOverClock } from "./useTakeOverClock";

export type VideoBatchRunInput = {
  version?: 1;
  modality: "video";
  model: string;
  prompt: string;
  source: MediaRef | null;
  sourceCount: number;
  cameraTrajectory?: readonly CameraKeyframe[];
  settings?: LlmVideoSettings;
  runCount: number;
  gen: GenerationDraft;
};

export type ImageBatchRunInput = {
  version?: 1;
  modality: "image";
  model: string;
  prompt: string;
  sources: readonly MediaRef[];
  settings?: LlmImageSettings;
  runCount: number;
  gen: GenerationDraft;
};

export type MediaBatchRunInput =
  | VideoBatchRunInput
  | ImageBatchRunInput
  | {
      version: 2;
      modality: "image" | "video" | "audio" | "model";
      input: PersistedOperationSubmit;
      generateSeed?: boolean;
      originals?: readonly MediaRef[];
      /** Retain the final seeded request for a provenance-gated history commit. */
      retainFinalSubmission?: boolean;
      /** The operation's request cap: `constraints.request.maxBytes`, or Bun's limit when unknown. */
      maxRequestBytes: number;
      runCount: number;
      gen: GenerationDraft;
      /** Per-run requests for a prompt sequence or ordered list of frame pairs. */
      children?: readonly MediaSequenceChild[];
    };

/** Whether a running batch waits on the network or on a free slot. */
export type MediaJobConnection = "ok" | "reconnecting" | "waiting_for_slot";

/**
 * Another device's batch on this node (sync spec §10): one it drives, open,
 * or finalized with notices that need a driver.
 */
export type MediaJobElsewhere = {
  /** Open: the footer reads "Running on another device". */
  running: boolean;
  /**
   * Take over is offered: this device has seen its `drivenAt` stay the same
   * for `TAKE_OVER_AFTER_MS` of its own caught-up time, and this tab holds
   * the canvas lock.
   */
  canTakeOver: boolean;
};

export type VideoObserverNotice = {
  jobId: string;
  diagnostic?: string;
  issue:
    | VideoObservingIssue
    | "recipe_unreadable"
    | "status_unavailable"
    | "failed";
  canDismiss: boolean;
  canCheckAgain: boolean;
  canRetryResult: boolean;
};

type UseMediaJobBatchArgs = {
  nodeId: string;
  data: Record<string, unknown>;
  /** The node's kind of job: which ledger it owns and which ids it mints. */
  modality: MediaJobModality;
  adapter: MediaJobAdapter;
  history: FlowLlmHistoryRecord | null;
  historyHydrated?: boolean;
  /** False once the node's live modality no longer matches its ledger's. */
  liveModalityMatches: boolean;
  onMediaCommitted: (
    jobId: string,
    media: MediaRef,
    context: PersistedVideoContext,
    mock: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  selectBatchWinner: (
    batchId: string,
    liveModalityMatches: boolean
  ) => Promise<{ ok: boolean; error?: string; modelChanged?: boolean }>;
  notify: (message: string) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  generation?: GenerationNodeTransport;
  generationKind?: GenerationKind;
  projectMedia?: (media: MediaRef, version?: FlowLlmHistoryVersion) => void;
};

function entryJobId(entry: PersistedMediaEntry): string {
  return entry.state === "settled" ? entry.jobId : entry.execution.jobId;
}

function applyLedgerToBatch(
  batch: PersistedMediaBatch,
  action: VideoLedgerAction
): PersistedMediaBatch {
  const replaceEntry = (
    jobId: string,
    next: PersistedMediaEntry
  ): PersistedMediaBatch => ({
    ...batch,
    entries: batch.entries.map((entry) =>
      entryJobId(entry) === jobId ? next : entry
    ),
  });

  switch (action.type) {
    case "transition":
      return replaceEntry(action.execution.jobId, {
        state: "pending",
        execution: action.execution,
      });
    case "settle":
      if (!("jobId" in action)) {
        return batch;
      }
      return replaceEntry(action.jobId, {
        state: "settled",
        jobId: action.jobId,
        context: action.context,
        outcome: action.outcome,
        ...(action.error === undefined ? {} : { error: action.error }),
      });
    case "observe":
      if (!("jobId" in action)) {
        return batch;
      }
      return replaceEntry(action.jobId, {
        state: "observing",
        execution: action.execution,
        issue: action.issue,
      });
    default:
      return batch;
  }
}

function joinHistory(
  batch: PersistedMediaBatch,
  history: FlowLlmHistoryRecord | null
): PersistedMediaBatch {
  if (history === null) {
    return batch;
  }
  const committed = new Set(history.versions.map((version) => version.id));
  return {
    ...batch,
    entries: batch.entries.map((entry) => {
      if (entry.state !== "pending") {
        return entry;
      }
      const jobId = entry.execution.jobId;
      if (!committed.has(jobId)) {
        return entry;
      }
      return {
        state: "settled" as const,
        jobId,
        context: entry.execution.context,
        outcome: "ok" as const,
      };
    }),
  };
}

function pendingEntries(batch: PersistedMediaBatch): PersistedMediaEntry[] {
  return batch.entries.filter((entry) => entry.state === "pending");
}

function isOpenBatch(batch: PersistedMediaBatch | null): boolean {
  return batch !== null && !batch.finalized;
}

function hasCommittedEntry(batch: PersistedMediaBatch): boolean {
  return batch.entries.some(
    (entry) => entry.state === "settled" && entry.outcome === "ok"
  );
}

function finalizeBatch(batch: PersistedMediaBatch): PersistedMediaBatch | null {
  const remaining = batch.entries.filter(
    (entry) => entry.state === "observing"
  );
  if (remaining.length === 0) {
    return null;
  }
  return { ...batch, finalized: true, entries: remaining };
}

type ObservingEntry = Extract<PersistedMediaEntry, { state: "observing" }>;
type ObserverExecution = ObservingEntry["execution"];

const DISMISS_ONLY_ISSUES: ReadonlySet<VideoObservingIssue> = new Set([
  "artifact_blocked",
  "artifact_missing",
  "result_invalid",
  "store_inconsistent",
]);

const CHECK_AGAIN_ISSUES: ReadonlySet<VideoObservingIssue> = new Set([
  "submission_unknown",
  "result_unknown",
  "fencing_missing",
]);

function observingEntryFor(
  batch: PersistedMediaBatch,
  jobId: string
): ObservingEntry | null {
  const entry = batch.entries.find(
    (candidate) =>
      candidate.state === "observing" && entryJobId(candidate) === jobId
  );
  return entry?.state === "observing" ? entry : null;
}

function replaceObserver(
  batch: PersistedMediaBatch,
  jobId: string,
  execution: ObserverExecution,
  issue: VideoObservingIssue
): PersistedMediaBatch {
  return {
    ...batch,
    entries: batch.entries.map((entry) =>
      entryJobId(entry) === jobId
        ? { state: "observing", execution, issue }
        : entry
    ),
  };
}

function removeObserver(
  batch: PersistedMediaBatch,
  jobId: string
): PersistedMediaBatch | null {
  const entries = batch.entries.filter((entry) => entryJobId(entry) !== jobId);
  return entries.length === 0 ? null : { ...batch, entries };
}

type ObserverResultContinuation = "stop" | "continue" | { sleepMs: number };
type DispatchObservers = (
  jobId: string | undefined,
  signal: AbortSignal,
  controller?: AbortController,
  options?: ObserverDispatchOptions
) => Promise<void>;
type ObserverDispatchOptions = {
  /**
   * Retry result's follow-up: the job is read even though its notice is
   * dismiss-only, and the read opens the stream, so the ring for the save
   * the retry started arrives with no run open.
   */
  follow?: boolean;
};
type BatchUpdate = (
  batch: PersistedMediaBatch | null
) => PersistedMediaBatch | null;
/**
 * The batch a ledger write continues, checked against the document before
 * it writes (sync spec §10), or `null` for a batch's first write (Run's),
 * which builds on whatever the node holds.
 */
type DrivenBatchId = string | null;
type PersistBatchOptions = {
  /** A ledger write's own kind: a heartbeat's save moves no `editedAt` (sync spec §10). */
  heartbeat?: boolean;
  /**
   * Asked first, on the batch the write builds on: true writes and saves
   * nothing, and the write answers false (Run over another device's open
   * batch; Take over of a batch its driver wrote again).
   */
  declines?: (base: PersistedMediaBatch | null) => boolean;
};
type DispatchPendingOutcome =
  | { ok: true }
  | {
      ok: false;
      error: string;
    };

/**
 * The one coordinator for a node's media jobs, image or video: it saves each
 * batch before its first submit, resumes it after a reload, and owns Stop,
 * finalization and the observer notices. `modality` picks the ledger
 * (`data.imageBatch` or `data.videoBatch`) and the id prefix.
 */
function useLegacyMediaJobBatch({
  nodeId,
  data,
  modality,
  adapter,
  history,
  historyHydrated = true,
  liveModalityMatches,
  onMediaCommitted,
  selectBatchWinner,
  notify,
  sleep,
  now,
  legacyEnabled,
  legacyAllowed,
  watchLegacy,
}: UseMediaJobBatchArgs & {
  legacyEnabled: boolean;
  legacyAllowed: () => boolean;
  watchLegacy: (watch: () => void) => () => void;
}): {
  phase: VideoJobPhase;
  error: string | null;
  stopError: string | null;
  run: (
    input: MediaBatchRunInput,
    admitted?: FinishCanvasActivity
  ) => Promise<NodeRunOutcome>;
  stop: () => Promise<void>;
  localStopNotice: string | null;
  dismiss: (jobId: string) => Promise<void>;
  /** Clears `error`, and a failed phase with it. */
  dismissError: () => void;
  checkAgain: (jobId: string) => Promise<void>;
  retryResult: (jobId: string) => Promise<void>;
  observers: VideoObserverNotice[];
  hasActiveBatch: boolean;
  hasOpenDocumentBatch: () => boolean;
  blocksDeletion: boolean;
  blocksNewRun: boolean;
  /** What the footer says while a run waits: reconnecting, or for a slot. */
  connection: MediaJobConnection;
  /** Features the host dropped, from the latest ready status. Not saved. */
  warnings: readonly ImageWarning[];
  /** A submit was refused because the server could not load the catalog. */
  catalogUnavailable: boolean;
  /** The open batch's settled counts, read from its ledger. */
  progress: LlmBatchProgress | null;
  /** Another device's batch on this node, or null (sync spec §10). */
  elsewhere: MediaJobElsewhere | null;
  /** Another device's open batch: a cancel for each of its job ids; writes nothing. */
  stopElsewhere: () => Promise<void>;
  /** Once offered: writes this device's id into the batch, then drives it. */
  takeOver: () => Promise<void>;
} {
  const strictWrite = useStrictNodeDataWrite();
  const preparation = useFlowLeavePreparation();
  const storage = useFlowStorage();
  const { get: getMedia, put: putMedia } = storage.media;
  // Only the tab that holds the canvas lock sends job requests. Another tab
  // shows the ledger it loaded. It never becomes the writer in place: when
  // the lock reaches it, its lease goes stale and the editor remounts, and
  // the new mount picks the batch up once its history hydrates.
  const isWriter = useCanvasWriterStatus() === "owner";
  const writer = React.useRef(isWriter);
  writer.current = isWriter;
  const canDrive = React.useCallback(
    () => writer.current && legacyAllowed(),
    [legacyAllowed]
  );
  const batchRef = React.useRef<PersistedMediaBatch | null>(null);
  // Stop raises the epoch: a dispatch started before it launches nothing
  // more, while the dispatch Stop starts itself sends the cancels.
  const stopEpochRef = React.useRef(0);
  // Runs whose batch's first write has not answered yet. A Stop pressed
  // meanwhile leaves the batch to its Run, which stops it once that write
  // answers (`run`).
  const firstWritesRef = React.useRef(0);
  const controllersRef = React.useRef(new Set<AbortController>());
  const observerAbortRef = React.useRef<AbortController | null>(null);
  const observerControllersRef = React.useRef(
    new Map<string, AbortController>()
  );
  const dispatchObserversRef = React.useRef<DispatchObservers | null>(null);
  // Jobs whose result could not be stored in this session. The automatic
  // observer check runs on every render of a finalized batch, so it skips
  // them: storage that keeps failing would otherwise download the result
  // again each time. Check again, or a reload, tries them.
  const unsavedJobIdsRef = React.useRef(new Set<string>());
  // Batches this device stopped driving because it found them taken over or
  // replaced (sync spec §10). Until the store catches up with the document,
  // the batch this device last wrote still reads as its own; this keeps every
  // drive path off it meanwhile.
  const stoppedBatchIdsRef = React.useRef(new Set<string>());
  // Per batch, the job ids this device dispatched in this session: each
  // pending entry it sent as a submit, a resume or a cancel. A batch lost to
  // a merge cancels these (sync spec §10), never the winner's jobs or a run
  // that never left.
  const dispatchedJobIdsRef = React.useRef(new Map<string, Set<string>>());
  const canvasDoc = useCanvasDoc();
  // The heartbeat (sync spec §10): in the synced kind the driver writes its
  // open batch at least every DRIVER_HEARTBEAT_MS, so another device never
  // reads it as gone. Every ledger write moves `drivenAt`, so the timer
  // restarts at each; it fires only after that long without one.
  const heartbeatTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const heartbeatRef = React.useRef<(() => void) | null>(null);
  // False once the node unmounts (StrictMode's simulated unmount sets it back).
  const liveRef = React.useRef(true);
  // Another device's batch Take over is offered for, as the last render
  // showed it (sync spec §10); null while it is not offered.
  const takeOverOfferRef = React.useRef<TakeOverWatch | null>(null);
  const [phase, setPhase] = React.useState<VideoJobPhase>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const [stopError, setStopError] = React.useState<string | null>(null);
  const [localStopNotice, setLocalStopNotice] = React.useState<string | null>(
    null
  );
  const [hydrated, setHydrated] = React.useState(false);
  const historyHydratedRef = React.useRef(historyHydrated);
  const connectionsRef = React.useRef(
    new Map<string, Exclude<MediaJobConnection, "ok">>()
  );
  const [connection, setConnection] = React.useState<MediaJobConnection>("ok");
  const [warnings, setWarnings] = React.useState<readonly ImageWarning[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = React.useState(false);

  const publishConnection = React.useCallback(() => {
    const waiting = [...connectionsRef.current.values()];
    setConnection(
      waiting.includes("waiting_for_slot")
        ? "waiting_for_slot"
        : waiting.includes("reconnecting")
          ? "reconnecting"
          : "ok"
    );
  }, []);

  const handleNotice = React.useCallback(
    (notice: MediaJobNotice) => {
      if (notice.type === "connection") {
        if (notice.state === "ok") {
          connectionsRef.current.delete(notice.jobId);
        } else {
          connectionsRef.current.set(notice.jobId, notice.state);
        }
        publishConnection();
        return;
      }
      if (notice.type === "local_model_stop") {
        setLocalStopNotice("Stopped in Muse. fal may still finish this run.");
        return;
      }
      if (notice.type === "catalog_unavailable") {
        setCatalogUnavailable(true);
        return;
      }
      if (notice.type === "contract_changed") {
        $modelCatalogRefresh.set($modelCatalogRefresh.get() + 1);
        return;
      }
      setWarnings(notice.warnings);
    },
    [publishConnection]
  );

  const kindTitle = MEDIA_JOB_TITLES[modality];
  const modalityWord = MEDIA_JOB_WORDS[modality];
  const readLedger = React.useCallback(
    (nodeData: Record<string, unknown>): PersistedMediaBatch | null => {
      if (modality === "image") {
        return readImageBatch(nodeData);
      }
      return modality === "audio"
        ? readAudioBatch(nodeData)
        : modality === "model"
          ? readModelBatch(nodeData)
          : readVideoBatch(nodeData);
    },
    [modality]
  );

  const readBatch = React.useCallback(() => {
    const raw = readLedger(data);
    if (raw === null) {
      return null;
    }
    return joinHistory(raw, history);
  }, [data, history, readLedger]);

  // Whose a batch is (sync spec §10) is judged against this device's id, or
  // `null` in the local kind: no other device exists there, so every batch
  // is this device's, whatever id it carries. Writes still stamp the id.
  const judgedDeviceId = React.useCallback(
    (): string | null => (storage.sync === null ? null : storage.deviceId()),
    [storage]
  );

  // This device drives a batch only while it is this device's (sync spec
  // §10), in addition to the owner gate, and not one it stopped driving.
  const drives = React.useCallback(
    (batch: PersistedMediaBatch) =>
      isOwnBatch(batch, judgedDeviceId()) &&
      !stoppedBatchIdsRef.current.has(batch.batchId),
    [judgedDeviceId]
  );

  /**
   * The next heartbeat, `delayMs` from now, in place of any waiting; none in
   * the local kind, and none once the node unmounted (a write that answers
   * after that starts none).
   */
  const startHeartbeat = React.useCallback(
    (delayMs: number) => {
      if (heartbeatTimerRef.current !== null) {
        clearTimeout(heartbeatTimerRef.current);
      }
      heartbeatTimerRef.current = null;
      if (storage.sync === null || !liveRef.current) {
        return;
      }
      heartbeatTimerRef.current = setTimeout(() => {
        heartbeatTimerRef.current = null;
        heartbeatRef.current?.();
      }, delayMs);
    },
    [storage]
  );

  // Stops driving `batchId`, found taken over or replaced (sync spec §10):
  // every run and observer is aborted and nothing more is launched for it. A
  // taken-over batch cancels nothing: its new driver resumes every job. A
  // replaced one cancels the jobs this device dispatched for it that `holder`
  // (the batch the document holds now) does not hold, since nobody else will
  // settle them; one request each, whose answer changes nothing here.
  const stopDriving = React.useCallback(
    (
      batchId: string,
      verdict: Exclude<DrivenBatchVerdict, "driving">,
      holder: PersistedMediaBatch | null
    ) => {
      if (stoppedBatchIdsRef.current.has(batchId)) {
        return;
      }
      stoppedBatchIdsRef.current.add(batchId);
      stopEpochRef.current += 1;
      for (const controller of controllersRef.current) {
        controller.abort();
      }
      observerAbortRef.current?.abort();
      for (const controller of observerControllersRef.current.values()) {
        controller.abort();
      }
      setPhase("idle");
      if (verdict === "taken-over") {
        return;
      }
      const held = new Set(holder?.entries.map(entryJobId) ?? []);
      for (const jobId of dispatchedJobIdsRef.current.get(batchId) ?? []) {
        if (!held.has(jobId)) {
          adapter.cancel(jobId).catch((cause) => {
            console.warn("flow: a lost batch's cancel failed", jobId, cause);
          });
        }
      }
    },
    [adapter]
  );

  // The node's batch as the canvas document holds it now, with every merged
  // change, a remote one still in React Flow's queue included; `undefined`
  // when no document is attached (sync spec §10).
  const documentBatch = React.useCallback(():
    | PersistedMediaBatch
    | null
    | undefined => {
    if (canvasDoc.$doc.get() === null) {
      return;
    }
    return readLedger(
      withDocumentValues({}, LEDGER_DATA_KEYS[modality], (key) =>
        canvasDoc.dataValue(nodeId, key)
      )
    );
  }, [canvasDoc, modality, nodeId, readLedger]);

  // Before a run's version is appended: whether `batchId` is still this
  // device's to drive, read from the document, where another device's change
  // lands before React Flow's queue drains. One that is not stops here (sync
  // spec §10). With no document attached nothing but this tab writes the
  // ledger, and the next ledger write checks the store.
  const stillDrives = React.useCallback(
    (batchId: string): boolean => {
      if (!canDrive() || stoppedBatchIdsRef.current.has(batchId)) {
        return false;
      }
      const held = documentBatch();
      if (held === undefined) {
        return true;
      }
      const verdict = drivenBatchVerdict(held, batchId, judgedDeviceId());
      if (verdict === "driving") {
        return true;
      }
      stopDriving(batchId, verdict, held);
      return false;
    },
    [canDrive, documentBatch, judgedDeviceId, stopDriving]
  );

  // A ledger write patches the node before its save answers, and a save that
  // rejects takes the patch back (sync spec §7, row 20). While a write is
  // pending the node's data can hold a ledger storage does not, so the effect
  // below that acts on node data waits for every pending write to answer,
  // and then runs again if it would have started something meanwhile.
  const ledgerWritesRef = React.useRef(0);
  const effectWaitedRef = React.useRef(false);
  const [ledgerWritesAnswered, setLedgerWritesAnswered] = React.useState(0);
  const answerLedgerWrite = React.useCallback(() => {
    ledgerWritesRef.current -= 1;
    if (ledgerWritesRef.current === 0 && effectWaitedRef.current) {
      effectWaitedRef.current = false;
      setLedgerWritesAnswered((count) => count + 1);
    }
  }, []);

  /**
   * Writes the ledger; false when nothing was written: the check before the
   * write stopped it, or `options.declines` declined it.
   */
  const persistBatch = React.useCallback(
    async (
      update: BatchUpdate,
      driven: DrivenBatchId,
      options: PersistBatchOptions = {}
    ): Promise<boolean> => {
      let persistedBatch: PersistedMediaBatch | null = null;
      const check: { declined: boolean } = { declined: false };
      ledgerWritesRef.current += 1;
      // The write hands its patch the ledger keys as the canvas document
      // holds them (`documentKeys`), so the batch it builds on, and every
      // check an update makes, is the document's: a merged remote change
      // still in React Flow's queue included, and a batch the merge removed
      // reads as none. With no document attached, the store's (sync spec
      // §10).
      await strictWrite(
        nodeId,
        (nodeData) => {
          if (!canDrive()) {
            check.declined = true;
            return null;
          }
          const currentRaw = readLedger(nodeData);
          const current =
            currentRaw === null ? null : joinHistory(currentRaw, history);
          // Before each ledger write the driver reads its batch back: one
          // taken over or replaced stops here, in the write's own turn, and
          // writes nothing (sync spec §10).
          if (driven !== null) {
            const verdict = drivenBatchVerdict(
              current,
              driven,
              judgedDeviceId()
            );
            if (verdict !== "driving") {
              check.declined = true;
              stopDriving(driven, verdict, current);
              return null;
            }
          }
          if (options.declines?.(current) === true) {
            check.declined = true;
            return null;
          }
          const updated = update(current);
          // Every ledger write stamps the batch it writes with this device and
          // its clock, whatever the update built it from (sync spec §10). A
          // deleted batch stays deleted.
          persistedBatch =
            updated === null
              ? null
              : {
                  ...updated,
                  deviceId: storage.deviceId(),
                  drivenAt: now === undefined ? Date.now() : now(),
                };
          if (persistedBatch === null) {
            if (modality === "image") {
              const { imageBatch: _imageBatch, ...next } = nodeData;
              return next;
            }
            if (modality === "audio") {
              const { audioBatch: _audioBatch, ...next } = nodeData;
              return next;
            }
            if (modality === "model") {
              const { modelBatch: _modelBatch, ...next } = nodeData;
              return next;
            }
            // Drops the ledger and both legacy id fields in one go.
            const {
              videoBatch: _videoBatch,
              jobIds: _jobIds,
              jobId: _jobId,
              ...next
            } = nodeData;
            return next;
          }
          if (modality === "image") {
            return { ...nodeData, imageBatch: persistedBatch };
          }
          return modality === "audio"
            ? { ...nodeData, audioBatch: persistedBatch }
            : modality === "model"
              ? { ...nodeData, modelBatch: persistedBatch }
              : { ...nodeData, videoBatch: persistedBatch };
        },
        {
          documentKeys: LEDGER_DATA_KEYS[modality],
          heartbeat: options.heartbeat === true,
        }
      ).finally(answerLedgerWrite);
      if (check.declined) {
        return false;
      }
      batchRef.current = persistedBatch;
      // The write moved `drivenAt`: while the batch stays open, the next
      // heartbeat is due a full DRIVER_HEARTBEAT_MS later. A heartbeat still
      // waiting once it closed finds it closed and writes nothing.
      if (isOpenBatch(batchRef.current)) {
        startHeartbeat(DRIVER_HEARTBEAT_MS);
      }
      return true;
    },
    [
      answerLedgerWrite,
      canDrive,
      history,
      judgedDeviceId,
      modality,
      nodeId,
      now,
      readLedger,
      startHeartbeat,
      stopDriving,
      storage,
      strictWrite,
    ]
  );

  /** A run's ledger action for the batch `batchId` that dispatched it. */
  const applyLedger = React.useCallback(
    async (action: VideoLedgerAction, batchId: string, signal: AbortSignal) => {
      if (signal.aborted) {
        return;
      }
      const current = batchRef.current ?? readBatch();
      if (current === null) {
        return;
      }

      if (action.type === "commit" && "jobId" in action && "media" in action) {
        // A batch taken over is appended by its new driver; one replaced, by
        // nobody (sync spec §10).
        if (!stillDrives(batchId)) {
          return;
        }
        const contextEntry = current.entries.find(
          (entry) => entryJobId(entry) === action.jobId
        );
        const context =
          contextEntry?.state === "pending"
            ? contextEntry.execution.context
            : contextEntry?.state === "settled"
              ? contextEntry.context
              : {
                  batchId: current.batchId,
                  launchIndex: 0,
                  total: current.total,
                };
        const reconciled = context.verifyAccepted
          ? await reconcileRetainedSubmission(action.jobId, context, adapter)
          : ({ ok: true, context } satisfies {
              ok: true;
              context: PersistedVideoContext;
            });
        if (!reconciled.ok) {
          throw new Error(reconciled.error);
        }
        if (signal.aborted || !stillDrives(batchId)) {
          return;
        }
        const commitResult = await onMediaCommitted(
          action.jobId,
          action.media,
          reconciled.context,
          action.mock
        );
        if (!commitResult.ok) {
          throw new Error(commitResult.error ?? "History write failed");
        }
      }
      if (signal.aborted) {
        return;
      }

      await persistBatch((current) => {
        if (signal.aborted) {
          return current;
        }
        if (current === null) {
          return null;
        }
        let next = applyLedgerToBatch(current, action);
        if (
          action.type === "result_invalid" ||
          action.type === "result_unsaved"
        ) {
          // An unsaved result can be fetched again: Check again does that.
          next = replaceObserver(
            next,
            action.jobId,
            {
              kind: "resume",
              jobId: action.jobId,
              context: action.context,
            },
            action.type === "result_invalid"
              ? "result_invalid"
              : "result_unknown"
          );
        }
        return next;
      }, batchId);
      if (
        (action.type === "result_invalid" ||
          action.type === "result_unsaved") &&
        !signal.aborted
      ) {
        if (action.type === "result_unsaved") {
          unsavedJobIdsRef.current.add(action.jobId);
        }
        // The notice names only the issue; the reason is the run's error.
        setError(action.error);
      }
    },
    [adapter, onMediaCommitted, persistBatch, readBatch, stillDrives]
  );

  const updateObserver = React.useCallback(
    async (
      jobId: string,
      execution: ObserverExecution,
      issue: VideoObservingIssue
    ) => {
      const current = batchRef.current ?? readBatch();
      if (current === null || !drives(current)) {
        return;
      }
      await persistBatch(
        (latest) =>
          latest === null
            ? null
            : replaceObserver(latest, jobId, execution, issue),
        current.batchId
      );
    },
    [drives, persistBatch, readBatch]
  );

  const removeObserverEntry = React.useCallback(
    async (jobId: string) => {
      const current = batchRef.current ?? readBatch();
      if (current === null || !drives(current)) {
        return;
      }
      await persistBatch(
        (latest) => (latest === null ? null : removeObserver(latest, jobId)),
        current.batchId
      );
    },
    [drives, persistBatch, readBatch]
  );

  const commitObserverResult = React.useCallback(
    async (
      jobId: string,
      resultOutcome: Awaited<ReturnType<MediaJobAdapter["result"]>>,
      signal?: AbortSignal
    ): Promise<ObserverResultContinuation> => {
      const isAborted = () => signal?.aborted === true;
      if (isAborted()) {
        return "stop";
      }
      const current = batchRef.current ?? readBatch();
      const entry = current === null ? null : observingEntryFor(current, jobId);
      if (current === null || entry === null || !drives(current)) {
        return "stop";
      }

      const resultAction = resultLedgerAction(resultOutcome, {
        clientMinted: isClientJobId(jobId),
      });
      if (isAborted()) {
        return "stop";
      }
      if (resultAction.type === "keep_pending") {
        return {
          sleepMs: resultAction.retryAfterMs ?? OBSERVER_CHECK_DELAY_MS,
        };
      }
      if (resultAction.type === "observe") {
        if (isAborted()) {
          return "stop";
        }
        await updateObserver(jobId, entry.execution, resultAction.issue);
        return "stop";
      }
      if (resultAction.type === "fence_then_settle") {
        if (isAborted()) {
          return "stop";
        }
        await updateObserver(
          jobId,
          {
            kind: "cancel",
            jobId,
            context: entry.execution.context,
          },
          "fencing_missing"
        );
        return "continue";
      }
      if (resultAction.type === "settle") {
        if (isAborted()) {
          return "stop";
        }
        notify(`${kindTitle} job ${resultAction.outcome}`);
        await removeObserverEntry(jobId);
        return "stop";
      }
      if (!resultOutcome.ok) {
        return "stop";
      }

      let committed: Awaited<ReturnType<typeof commitMediaBlob>>;
      try {
        committed = await commitMediaBlob(
          resultOutcome.blob,
          modality,
          putMedia,
          replacementResultMime(entry.execution.context.gen)
        );
      } catch (cause) {
        unsavedJobIdsRef.current.add(jobId);
        setError(saveFailureMessage(modality, cause));
        return "stop";
      }
      if (isAborted()) {
        return "stop";
      }
      if ("error" in committed) {
        await updateObserver(jobId, entry.execution, "result_invalid");
        setError(committed.error);
        return "stop";
      }

      if (isAborted() || !stillDrives(current.batchId)) {
        return "stop";
      }
      const reconciled = entry.execution.context.verifyAccepted
        ? await reconcileRetainedSubmission(
            jobId,
            entry.execution.context,
            adapter
          )
        : ({ ok: true, context: entry.execution.context } satisfies {
            ok: true;
            context: PersistedVideoContext;
          });
      if (!reconciled.ok) {
        unsavedJobIdsRef.current.add(jobId);
        setError(reconciled.error);
        return "stop";
      }
      if (isAborted() || !stillDrives(current.batchId)) {
        return "stop";
      }
      const commitResult = await onMediaCommitted(
        jobId,
        committed,
        reconciled.context,
        resultOutcome.mock === true
      );
      if (!commitResult.ok) {
        unsavedJobIdsRef.current.add(jobId);
        setError(commitResult.error ?? "History write failed");
        return "stop";
      }

      if (isAborted()) {
        return "stop";
      }
      const winner = await selectBatchWinner(
        entry.execution.context.batchId,
        liveModalityMatches
      );
      if (winner.modelChanged) {
        setError(`Model changed away from ${modalityWord} during batch`);
        return "stop";
      }
      if (!winner.ok) {
        setError(winner.error ?? "Selection failed");
        return "stop";
      }
      if (isAborted()) {
        return "stop";
      }
      await removeObserverEntry(jobId);
      return "stop";
    },
    [
      adapter,
      drives,
      kindTitle,
      liveModalityMatches,
      modality,
      notify,
      onMediaCommitted,
      putMedia,
      readBatch,
      removeObserverEntry,
      selectBatchWinner,
      stillDrives,
      updateObserver,
    ]
  );

  const startObserverDispatch = React.useCallback(() => {
    if (!(historyHydrated && canDrive())) {
      return;
    }
    const dispatchObservers = dispatchObserversRef.current;
    if (dispatchObservers === null) {
      return;
    }
    if (observerAbortRef.current !== null) {
      return;
    }
    const controller = new AbortController();
    observerAbortRef.current = controller;
    dispatchObservers(undefined, controller.signal)
      .catch((cause) => {
        setError(
          cause instanceof Error ? cause.message : "Observer check failed"
        );
      })
      .finally(() => {
        if (observerAbortRef.current === controller) {
          observerAbortRef.current = null;
        }
      });
  }, [canDrive, historyHydrated]);

  const dispatchPending =
    React.useCallback(async (): Promise<DispatchPendingOutcome> => {
      if (!(historyHydrated && canDrive())) {
        return { ok: true };
      }
      const batch = batchRef.current ?? readBatch();
      // Another device's batch is that device's to dispatch, settle and
      // finalize; one this device stopped driving is nobody's here.
      if (batch === null || batch.finalized || !drives(batch)) {
        return { ok: true };
      }
      batchRef.current = batch;
      if (heartbeatTimerRef.current === null) {
        // This session's first heartbeat of the batch, armed at its pickup
        // whatever is left to do: a batch whose winner cannot be selected
        // stays open, and its device is alive. DRIVER_HEARTBEAT_MS after the
        // `drivenAt` it holds, which this device's clock wrote (the batch is
        // this device's), or at once for one with none.
        const at = now === undefined ? Date.now() : now();
        startHeartbeat(
          batch.drivenAt === undefined
            ? 0
            : Math.min(
                DRIVER_HEARTBEAT_MS,
                Math.max(0, batch.drivenAt + DRIVER_HEARTBEAT_MS - at)
              )
        );
      }
      const pending = pendingEntries(batch);
      if (pending.length === 0 && !hasCommittedEntry(batch)) {
        // Nothing to select, so close the batch here. Asking for a winner
        // fails every time, and Stop and reload both land back here.
        const finalized = finalizeBatch(batch);
        if (!(await persistBatch(() => finalized, batch.batchId))) {
          return { ok: true };
        }
        startObserverDispatch();
        const failed = batch.entries.filter(
          (entry) => entry.state === "settled" && entry.outcome === "failed"
        );
        // An image node reads as failed, as image runs always have.
        setPhase(modality === "image" && failed.length > 0 ? "failed" : "idle");
        if (failed.length === 0) {
          return { ok: false, error: ABORTED_ERROR };
        }
        const reasons = [
          ...new Set(
            failed.flatMap((entry) =>
              entry.state === "settled" && entry.error !== undefined
                ? [entry.error]
                : []
            )
          ),
        ];
        const summary = `${failed.length} of ${batch.total} ${modalityWord} runs failed`;
        const message =
          reasons.length === 0 ? summary : `${summary}: ${reasons.join("; ")}`;
        setError(message);
        return { ok: false, error: message };
      }
      if (pending.length === 0) {
        const winner = await selectBatchWinner(
          batch.batchId,
          liveModalityMatches
        );
        if (winner.modelChanged) {
          const message = `Model changed away from ${modalityWord} during batch`;
          setError(message);
          const finalized = finalizeBatch(batch);
          await persistBatch(() => finalized, batch.batchId);
          startObserverDispatch();
          return { ok: false, error: message };
        }
        if (!winner.ok) {
          const message = winner.error ?? "Selection failed";
          setError(message);
          return { ok: false, error: message };
        }
        const finalized = finalizeBatch(batch);
        if (!(await persistBatch(() => finalized, batch.batchId))) {
          return { ok: true };
        }
        setPhase("idle");
        startObserverDispatch();
        return { ok: true };
      }

      setPhase("running");
      const epoch = stopEpochRef.current;
      const result = await runLlmBatch({
        count: pending.length,
        limit: LLM_RUN_CONCURRENCY[modality],
        shouldStop: () => stopEpochRef.current !== epoch || !canDrive(),
        onSettled: () => undefined,
        runOnce: async (index) => {
          const entry = pending[index - 1];
          if (entry?.state !== "pending") {
            return "failed";
          }
          const controller = new AbortController();
          controllersRef.current.add(controller);
          const dispatched =
            dispatchedJobIdsRef.current.get(batch.batchId) ?? new Set();
          dispatched.add(entry.execution.jobId);
          dispatchedJobIdsRef.current.set(batch.batchId, dispatched);
          try {
            let outcome: RunLlmBatchOutcome;
            try {
              const iteration = await runMediaJobIteration({
                modality,
                adapter,
                execution: entry.execution,
                get: getMedia,
                put: putMedia,
                signal: controller.signal,
                onLedger: (action) =>
                  applyLedger(action, batch.batchId, controller.signal),
                onNotice: handleNotice,
                ...(sleep === undefined ? {} : { sleep }),
                ...(now === undefined ? {} : { now }),
              });
              outcome =
                iteration.kind === "retryable"
                  ? "unresolved"
                  : iteration.outcome;
            } catch (cause) {
              // Nothing settled the entry, so it stays pending for a reload to
              // resume. The run still ends here, saying why.
              setError(
                cause instanceof Error
                  ? cause.message
                  : `${kindTitle} run failed`
              );
              outcome = "unresolved";
            }
            // The footer bar advances per image run; a video batch shows
            // progress only when it ends.
            if (modality === "image" && outcome !== "aborted") {
              recordLlmBatchSettle(nodeId, outcome);
            }
            return outcome;
          } finally {
            controllersRef.current.delete(controller);
            connectionsRef.current.delete(entry.execution.jobId);
            publishConnection();
          }
        },
      });

      if (
        result.completed > 0 &&
        (result.failed > 0 || result.unresolved > 0)
      ) {
        notify(
          `${result.failed + result.unresolved} of ${pending.length} ${modality} runs did not complete`
        );
      }

      const batchAfter = batchRef.current ?? readBatch();
      if (batchAfter !== null && pendingEntries(batchAfter).length === 0) {
        return dispatchPending();
      }

      if (batchAfter !== null && pendingEntries(batchAfter).length > 0) {
        setPhase("idle");
      }
      return { ok: true };
    }, [
      adapter,
      applyLedger,
      canDrive,
      drives,
      getMedia,
      handleNotice,
      historyHydrated,
      kindTitle,
      liveModalityMatches,
      modality,
      nodeId,
      notify,
      now,
      persistBatch,
      publishConnection,
      putMedia,
      readBatch,
      selectBatchWinner,
      sleep,
      startHeartbeat,
      startObserverDispatch,
    ]);

  const dispatchObservers = React.useCallback(
    async (
      jobId: string | undefined,
      signal: AbortSignal,
      controller?: AbortController,
      options: ObserverDispatchOptions = {}
    ) => {
      const follow = options.follow === true;
      const initial = batchRef.current ?? readBatch();
      if (
        !(canDrive() && historyHydrated) ||
        initial === null ||
        !initial.finalized
      ) {
        return;
      }

      // The automatic check leaves a dismiss-only notice alone, its
      // controller too: aborting it cut short a Retry result follow-up as
      // soon as its saved image re-rendered the node.
      const jobIds =
        jobId === undefined
          ? initial.entries
              .filter(
                (entry) =>
                  entry.state === "observing" &&
                  !DISMISS_ONLY_ISSUES.has(entry.issue)
              )
              .map(entryJobId)
              .filter((id) => !unsavedJobIdsRef.current.has(id))
          : [jobId];
      const wait = async (ms: number) => {
        const waitFn =
          sleep ??
          ((delay: number) =>
            new Promise<void>((resolve) => setTimeout(resolve, delay)));
        await waitFn(ms);
      };
      /** A ring for the job on a stream a run holds; never opens one. False when stopped. */
      const waitForRing = async (
        targetJobId: string,
        mark: JobChangeMark,
        requestSignal: AbortSignal
      ): Promise<boolean> => {
        try {
          await adapter.waitForChange(targetJobId, mark, {
            signal: requestSignal,
            open: follow,
          });
          return true;
        } catch {
          return false;
        }
      };
      const fetchResult = async (
        targetJobId: string,
        requestSignal: AbortSignal
      ): Promise<Awaited<ReturnType<MediaJobAdapter["result"]>>> => {
        try {
          return await adapter.result(targetJobId, { signal: requestSignal });
        } catch {
          return { ok: false, code: "retryable", error: "Network error" };
        }
      };

      await Promise.all(
        jobIds.map(async (targetJobId) => {
          if (controller === undefined) {
            observerControllersRef.current.get(targetJobId)?.abort();
          }
          const activeController = controller ?? new AbortController();
          observerControllersRef.current.set(targetJobId, activeController);
          const isAborted = () =>
            signal.aborted || activeController.signal.aborted;
          try {
            while (!isAborted()) {
              const current = batchRef.current ?? readBatch();
              // Another device's notices are that device's to check, Check
              // again's included (sync spec §10).
              if (current === null || !current.finalized || !drives(current)) {
                return;
              }
              const entry = observingEntryFor(current, targetJobId);
              if (
                entry === null ||
                (!follow && DISMISS_ONLY_ISSUES.has(entry.issue))
              ) {
                return;
              }
              // Taken before the read: a ring that lands while it is in flight
              // still wakes the wait below. A notice never opens the stream;
              // Retry result's follow-up does (`follow`).
              const mark = adapter.changeMark(targetJobId, { open: follow });

              if (entry.execution.kind === "resume") {
                let statusOutcome: Awaited<
                  ReturnType<MediaJobAdapter["status"]>
                >;
                try {
                  statusOutcome = await adapter.status(
                    targetJobId,
                    activeController.signal
                  );
                } catch {
                  statusOutcome = {
                    ok: false,
                    code: "retryable",
                    error: "Network error",
                  };
                }
                if (isAborted()) {
                  return;
                }

                const action = observerStatusAction(statusOutcome, {
                  clientMinted: isClientJobId(targetJobId),
                });
                if (action.type === "keep_observing") {
                  if (
                    !(await waitForRing(
                      targetJobId,
                      mark,
                      activeController.signal
                    ))
                  ) {
                    return;
                  }
                  continue;
                }
                if (action.type === "retry_backoff") {
                  await wait(action.retryAfterMs ?? OBSERVER_CHECK_DELAY_MS);
                  continue;
                }
                if (action.type === "remove_observer") {
                  await removeObserverEntry(targetJobId);
                  return;
                }
                if (action.type === "update_issue") {
                  await updateObserver(
                    targetJobId,
                    entry.execution,
                    action.issue
                  );
                  return;
                }
                if (action.type === "fence_cancel") {
                  await updateObserver(
                    targetJobId,
                    {
                      kind: "cancel",
                      jobId: targetJobId,
                      context: entry.execution.context,
                    },
                    action.issue
                  );
                  continue;
                }
                if (action.type === "terminal") {
                  notify(`${kindTitle} job ${action.outcome}`);
                  if (action.error !== undefined) {
                    // The server's reason (fal's, for a refused result) goes on
                    // the card, where Dismiss clears it.
                    setError(`${kindTitle} job failed: ${action.error}`);
                  }
                  await removeObserverEntry(targetJobId);
                  return;
                }

                const continuation = await commitObserverResult(
                  targetJobId,
                  await fetchResult(targetJobId, activeController.signal),
                  activeController.signal
                );
                if (continuation === "stop") {
                  return;
                }
                if (continuation === "continue") {
                  continue;
                }
                await wait(continuation.sleepMs);
                continue;
              }

              let cancelOutcome: Awaited<ReturnType<MediaJobAdapter["cancel"]>>;
              try {
                cancelOutcome = await adapter.cancel(
                  targetJobId,
                  activeController.signal
                );
              } catch {
                cancelOutcome = {
                  outcome: "retryable",
                  error: "Network error",
                };
              }
              if (isAborted()) {
                return;
              }

              const action = observerCancelAction(cancelOutcome, {
                clientMinted: isClientJobId(targetJobId),
              });
              if (action.type === "remove_observer") {
                await removeObserverEntry(targetJobId);
                return;
              }
              if (action.type === "keep_observing_cancel") {
                if (
                  !(await waitForRing(
                    targetJobId,
                    mark,
                    activeController.signal
                  ))
                ) {
                  return;
                }
                continue;
              }
              if (action.type === "retry_backoff") {
                await wait(action.retryAfterMs ?? OBSERVER_CHECK_DELAY_MS);
                continue;
              }
              if (action.type === "terminal") {
                notify(`${kindTitle} job ${action.outcome}`);
                await removeObserverEntry(targetJobId);
                return;
              }
              if (action.type === "switch_unknown") {
                await updateObserver(
                  targetJobId,
                  {
                    kind: "resume",
                    jobId: targetJobId,
                    context: entry.execution.context,
                  },
                  action.issue
                );
                if (action.issue === "store_inconsistent") {
                  return;
                }
                continue;
              }

              await updateObserver(
                targetJobId,
                {
                  kind: "resume",
                  jobId: targetJobId,
                  context: entry.execution.context,
                },
                "result_unknown"
              );
              const continuation = await commitObserverResult(
                targetJobId,
                await fetchResult(targetJobId, activeController.signal),
                activeController.signal
              );
              if (continuation === "stop") {
                return;
              }
              if (continuation === "continue") {
                continue;
              }
              await wait(continuation.sleepMs);
            }
          } finally {
            if (
              observerControllersRef.current.get(targetJobId) ===
              activeController
            ) {
              observerControllersRef.current.delete(targetJobId);
            }
          }
        })
      );
    },
    [
      adapter,
      canDrive,
      commitObserverResult,
      drives,
      kindTitle,
      notify,
      readBatch,
      removeObserverEntry,
      selectBatchWinner,
      sleep,
      updateObserver,
      historyHydrated,
    ]
  );
  dispatchObserversRef.current = dispatchObservers;

  // The heartbeat itself: a write of the open batch this device drives that
  // changes only its `drivenAt` (the stamp every ledger write makes), saved
  // marked `heartbeat`, so it moves no `editedAt` (sync spec §10). Only a
  // drive path arms it, so the owner gate already held. It names its batch,
  // so one taken over or replaced meanwhile stops here too; it never names
  // another device's batch the store now shows, which would read as taken
  // over and stop this device's own runs without the cancels a batch lost
  // to a merge sends. A ledger write still pending moves `drivenAt` itself,
  // and a heartbeat queued behind it would build on the batch that write
  // finalizes or removes, so it waits another round. One that fails is
  // tried again then.
  heartbeatRef.current = () => {
    const batch = batchRef.current ?? readBatch();
    if (batch === null || batch.finalized || !drives(batch)) {
      return;
    }
    if (ledgerWritesRef.current > 0) {
      startHeartbeat(DRIVER_HEARTBEAT_MS);
      return;
    }
    persistBatch((current) => current, batch.batchId, {
      heartbeat: true,
    }).catch(() => {
      // The provider reports a failed save; the next round tries again.
      startHeartbeat(DRIVER_HEARTBEAT_MS);
    });
  };

  // Pending entries are picked up once per mount, by whichever effect first
  // actually dispatches them: this tab is the writer and the history has
  // hydrated. A history that hydrates again ("Start a new history") must not
  // send the same jobs twice. `dispatchPending` itself stays re-entrant:
  // Stop and finalization call it while an earlier dispatch unwinds.
  const pickedUpRef = React.useRef(false);
  const pickUpPending = React.useCallback(
    (failure: string) => {
      if (pickedUpRef.current || !(historyHydrated && canDrive())) {
        return;
      }
      pickedUpRef.current = true;
      dispatchPending().catch((cause) => {
        setError(cause instanceof Error ? cause.message : failure);
      });
    },
    [canDrive, dispatchPending, historyHydrated]
  );

  React.useEffect(() => {
    if (hydrated) {
      return;
    }
    const batch = readBatch();
    batchRef.current = batch;
    setHydrated(true);
    if (
      batch !== null &&
      !batch.finalized &&
      historyHydrated &&
      pendingEntries(batch).length > 0
    ) {
      pickUpPending("Hydration failed");
    }
  }, [
    historyHydrated,
    hydrated,
    pickUpPending,
    readBatch,
    startObserverDispatch,
  ]);

  React.useEffect(() => {
    if (ledgerWritesRef.current > 0) {
      // Run again after the writes only if this run would start something:
      // a later render runs it anyway, and a needless one renders again.
      const pending = readBatch();
      if (
        hydrated &&
        historyHydrated &&
        pending !== null &&
        (pending.finalized || !historyHydratedRef.current)
      ) {
        effectWaitedRef.current = true;
      }
      return;
    }
    if (!legacyEnabled) {
      historyHydratedRef.current = false;
      return;
    }
    const wasHistoryHydrated = historyHydratedRef.current;
    historyHydratedRef.current = historyHydrated;
    if (!(hydrated && historyHydrated)) {
      return;
    }
    const batch = readBatch();
    batchRef.current = batch;
    if (batch?.finalized) {
      startObserverDispatch();
      return;
    }
    if (!wasHistoryHydrated && batch !== null) {
      pickUpPending("Finalization failed");
    }
  }, [
    historyHydrated,
    hydrated,
    ledgerWritesAnswered,
    legacyEnabled,
    pickUpPending,
    readBatch,
    startObserverDispatch,
  ]);

  React.useEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
      if (heartbeatTimerRef.current !== null) {
        clearTimeout(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      // StrictMode's simulated unmount aborts the first dispatch below; its
      // second mount must pick the entries up again.
      pickedUpRef.current = false;
      observerAbortRef.current?.abort();
      for (const controller of controllersRef.current) {
        controller.abort();
      }
      controllersRef.current.clear();
      for (const controller of observerControllersRef.current.values()) {
        controller.abort();
      }
      observerControllersRef.current.clear();
    };
  }, []);

  React.useEffect(() => {
    let allowed = legacyAllowed();
    return watchLegacy(() => {
      const wasAllowed = allowed;
      allowed = legacyAllowed();
      if (allowed || !wasAllowed) {
        return;
      }
      // Fence the browser driver immediately on a transport or Yjs change.
      // An observer departure issues no cancel and no legacy ledger write.
      if (heartbeatTimerRef.current !== null) {
        clearTimeout(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      pickedUpRef.current = false;
      stopEpochRef.current += 1;
      observerAbortRef.current?.abort();
      for (const controller of controllersRef.current) {
        controller.abort();
      }
      for (const controller of observerControllersRef.current.values()) {
        controller.abort();
      }
      setPhase("idle");
    });
  }, [legacyAllowed, watchLegacy]);

  // Stop's work once the epoch is raised: every pending entry of `batch`
  // becomes a cancel, saved before any of them is sent, then the cancels are
  // dispatched. Its write names the batch, so one taken over or replaced
  // writes nothing (sync spec §10).
  const cancelPending = React.useCallback(
    async (batch: PersistedMediaBatch) => {
      try {
        await persistBatch((current) => {
          if (current === null) {
            return null;
          }
          return {
            ...current,
            entries: current.entries.map((entry) =>
              entry.state === "pending"
                ? {
                    state: "pending" as const,
                    execution: {
                      kind: "cancel" as const,
                      jobId: entry.execution.jobId,
                      context: entry.execution.context,
                    },
                  }
                : entry
            ),
          };
        }, batch.batchId);
        setStopError(null);
      } catch {
        setStopError(
          "Stop could not be saved — reload restores the prior plan"
        );
        return;
      }

      await dispatchPending();
    },
    [dispatchPending, persistBatch]
  );

  const run = React.useCallback(
    async (
      input: MediaBatchRunInput,
      admitted?: FinishCanvasActivity
    ): Promise<NodeRunOutcome> => {
      if (!canDrive()) {
        return { ok: false, error: READ_ONLY_CANVAS_ERROR };
      }
      if (input.modality !== modality) {
        return {
          ok: false,
          error: `This node runs ${modalityWord} jobs, not ${MEDIA_JOB_WORDS[input.modality]} jobs`,
        };
      }
      setError(null);
      setStopError(null);
      setLocalStopNotice(null);
      setWarnings([]);
      setCatalogUnavailable(false);

      // Frozen here, so every resend asks for the same kind of answer.
      const mock = llmMockEnabled();
      const fileSizes =
        input.version === 2
          ? input.input.assets.map((asset) => asset.ref.size)
          : input.modality === "image"
            ? input.sources.map((source) => source.size)
            : input.source === null
              ? []
              : [input.source.size];
      const maxBytes =
        input.version === 2 ? input.maxRequestBytes : MAX_REQUEST_BODY_BYTES;
      if (
        requestBodyTooLarge(
          input.version === 2
            ? input.input.manifest
            : {
                model: input.model,
                prompt: input.prompt,
                settings: input.settings,
                ...(input.modality === "video" &&
                input.cameraTrajectory !== undefined
                  ? { cameraTrajectory: input.cameraTrajectory }
                  : {}),
                mock,
              },
          fileSizes,
          maxBytes
        )
      ) {
        const error = requestBodyTooLargeError(maxBytes);
        setError(error);
        return { ok: false, error };
      }

      const batchId = crypto.randomUUID();
      const total = input.runCount;
      const startedAt = Date.now();
      const planEntry = (launchIndex: number): PersistedMediaEntry => {
        if (input.version === 2) {
          const child = input.children?.[launchIndex] ?? input;
          const frozen = structuredClone(child.input);
          if (
            child.generateSeed &&
            !frozen.manifest.settings.some((setting) => setting.key === "seed")
          ) {
            frozen.manifest.settings = [
              ...frozen.manifest.settings,
              { key: "seed", value: randomSeed(), origin: "generated" },
            ];
          }
          return {
            state: "pending",
            execution: {
              kind: "submit",
              jobId: mintJobId(input.modality),
              input: frozen,
              context: {
                batchId,
                launchIndex,
                total,
                ...(input.retainFinalSubmission
                  ? { verifyAccepted: true }
                  : {}),
                gen: input.retainFinalSubmission
                  ? {
                      ...structuredClone(child.gen),
                      request: {
                        version: 2,
                        manifest: frozen.manifest,
                        assets: frozen.assets,
                      },
                      operationSettings: frozen.manifest.settings,
                      inputAssetIds: frozen.assets.map(
                        (asset) => asset.ref.assetId
                      ),
                      inputMedia: structuredClone(
                        child.gen.inputMedia ??
                          frozen.assets.map((asset) => asset.ref)
                      ),
                    }
                  : child.gen,
                // An image run stamps its own first submit; video and model keep the batch start.
                ...(input.modality === "image" ? {} : { startedAt }),
                ...(frozen.manifest.modelRef === MESHY_T25_MODEL
                  ? {
                      timeZone:
                        Intl.DateTimeFormat().resolvedOptions().timeZone,
                    }
                  : {}),
              },
            },
          };
        }
        if (input.modality === "image") {
          return {
            state: "pending",
            execution: {
              kind: "submit",
              jobId: mintImageJobId(),
              input: {
                model: input.model,
                prompt: input.prompt,
                sources: input.sources.map((source) => ({ ...source })),
                ...(input.settings === undefined
                  ? {}
                  : { settings: input.settings }),
                mock,
              },
              // An image run's start is its own first submit, stamped then.
              context: { batchId, launchIndex, total, gen: input.gen },
            },
          };
        }
        return {
          state: "pending",
          execution: {
            kind: "submit",
            jobId: mintVideoJobId(),
            input: {
              model: input.model,
              prompt: input.prompt,
              ...(input.source === null ? {} : { source: input.source }),
              ...(input.cameraTrajectory === undefined
                ? {}
                : {
                    cameraTrajectory: input.cameraTrajectory.map(
                      (keyframe) => ({ ...keyframe })
                    ),
                  }),
              ...(input.settings === undefined
                ? {}
                : { settings: input.settings }),
              mock,
            },
            context: { batchId, launchIndex, total, gen: input.gen, startedAt },
          },
        };
      };

      const batch: PersistedMediaBatch = {
        batchId,
        total,
        finalized: false,
        entries: Array.from({ length: total }, (_, launchIndex) =>
          planEntry(launchIndex)
        ),
      };

      // Only `stop()` and `stopDriving` raise the epoch, noted before the
      // batch's first write so a Stop pressed while that write is pending
      // counts too. A run stopped while it ran (a person's Stop, or a batch
      // this device stopped driving because another device took it over or
      // a merge replaced it, sync spec §10) was not finished here: it
      // answers aborted, as a stopped text run does, so a cascade stops at
      // this node. A run left paused raises nothing and answers ok.
      const epoch = stopEpochRef.current;
      const finish = admitted ?? preparation?.begin("saving the media job");
      if (finish === null) {
        return { ok: false, error: CANVAS_UPDATING };
      }
      let written: boolean;
      firstWritesRef.current += 1;
      try {
        // The batch's first write: it builds on whatever the node holds,
        // except another device's open batch, which refuses it (sync spec
        // §10). Read from the document, so one merged there while its patch
        // still waits in React Flow's queue refuses it too; the node's own
        // check reads the store.
        written = await persistBatch(
          (current) => {
            const retainedObservers =
              current?.entries.filter((entry) => entry.state === "observing") ??
              [];
            return {
              ...batch,
              entries: [...retainedObservers, ...batch.entries],
            };
          },
          null,
          {
            declines: (current) =>
              current !== null &&
              !current.finalized &&
              !isOwnBatch(current, judgedDeviceId()),
          }
        );
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : `Could not save ${modalityWord} batch`;
        setError(message);
        finish?.(new Error(message));
        return { ok: false, error: message };
      } finally {
        firstWritesRef.current -= 1;
      }
      if (!written) {
        const error = OPEN_BATCH_ERROR[modality];
        finish?.(new Error(error));
        return {
          ok: false,
          error,
        };
      }
      finish?.();
      if (stopEpochRef.current !== epoch) {
        // Stopped while the first write was pending: Stop left the batch to
        // this Run (`stop`). Nothing is dispatched; every run becomes a
        // cancel, saved and sent as Stop sends them.
        const stopped = batchRef.current;
        if (stopped !== null && drives(stopped)) {
          await cancelPending(stopped);
        }
        return { ok: false, error: ABORTED_ERROR };
      }

      setPhase("queued");
      const dispatchResult = await dispatchPending();
      if (
        stopEpochRef.current !== epoch ||
        stoppedBatchIdsRef.current.has(batchId)
      ) {
        return { ok: false, error: ABORTED_ERROR };
      }
      if (!dispatchResult.ok) {
        return dispatchResult;
      }
      return { ok: true };
    },
    [
      cancelPending,
      canDrive,
      dispatchPending,
      drives,
      judgedDeviceId,
      modality,
      persistBatch,
      preparation,
    ]
  );

  const stop = React.useCallback(async () => {
    if (!canDrive()) {
      return;
    }
    stopEpochRef.current += 1;
    for (const controller of controllersRef.current) {
      controller.abort();
    }
    // A Run whose first write has not answered stops its own batch once it
    // does, seeing the raised epoch: cancels written here too would be sent
    // twice.
    if (firstWritesRef.current > 0) {
      return;
    }

    const batch = batchRef.current ?? readBatch();
    // Another device's batch is not this device's to stop by writing it.
    if (batch === null || !drives(batch)) {
      return;
    }
    await cancelPending(batch);
  }, [canDrive, cancelPending, drives, readBatch]);

  const checkAgain = React.useCallback(
    async (jobId: string) => {
      if (!canDrive()) {
        return;
      }
      observerControllersRef.current.get(jobId)?.abort();
      const controller = new AbortController();
      await dispatchObservers(jobId, controller.signal, controller);
    },
    [canDrive, dispatchObservers]
  );

  const retryResult = React.useCallback(
    async (jobId: string) => {
      if (!canDrive()) {
        return;
      }
      const current = batchRef.current ?? readBatch();
      const entry = current === null ? null : observingEntryFor(current, jobId);
      if (
        current === null ||
        entry === null ||
        entry.issue !== "artifact_blocked" ||
        !drives(current)
      ) {
        return;
      }

      observerControllersRef.current.get(jobId)?.abort();
      const controller = new AbortController();
      observerControllersRef.current.set(jobId, controller);
      try {
        let resultOutcome: Awaited<ReturnType<MediaJobAdapter["result"]>>;
        try {
          resultOutcome = await adapter.result(jobId, {
            retry: true,
            signal: controller.signal,
          });
        } catch {
          resultOutcome = {
            ok: false,
            code: "retryable",
            error: "Network error",
          };
        }
        if (controller.signal.aborted) {
          return;
        }
        const continuation = await commitObserverResult(
          jobId,
          resultOutcome,
          controller.signal
        );
        // The retry handed the file back to the server's watcher: follow
        // the job to its saved result, its failure, or the blocked notice.
        if (continuation !== "stop") {
          await dispatchObservers(jobId, controller.signal, controller, {
            follow: true,
          });
        }
      } finally {
        if (observerControllersRef.current.get(jobId) === controller) {
          observerControllersRef.current.delete(jobId);
        }
      }
    },
    [
      adapter,
      canDrive,
      commitObserverResult,
      dispatchObservers,
      drives,
      readBatch,
    ]
  );

  const dismiss = React.useCallback(
    async (jobId: string) => {
      if (!canDrive()) {
        return;
      }
      const batch = batchRef.current ?? readBatch();
      // Dismissing writes the batch, and a write stamps this device's id
      // (sync spec §10): on another device's batch it would take it over.
      if (batch === null || !drives(batch)) {
        return;
      }
      observerControllersRef.current.get(jobId)?.abort();
      const dismissed = await persistBatch((current) => {
        if (current === null) {
          return null;
        }
        const nextEntries = current.entries.filter(
          (entry) => entryJobId(entry) !== jobId
        );
        return nextEntries.length === 0
          ? null
          : { ...current, entries: nextEntries };
      }, batch.batchId);
      if (dismissed) {
        notify("Dismissed — a paid result may remain unavailable");
      }
    },
    [canDrive, drives, notify, persistBatch, readBatch]
  );

  // The run's error lives in this tab only, so dismissing it writes nothing.
  // A failed image node goes back to reading its output, as before the run.
  const dismissError = React.useCallback(() => {
    setError(null);
    setPhase((current) => (current === "failed" ? "idle" : current));
  }, []);

  // Another device's batch on this node (sync spec §10). Stop sends a
  // cancel for each of its job ids and writes nothing: the driving device
  // sees the cancellations and settles the batch. The cancel route is
  // idempotent and owner-checked, and a job already ended or of unknown
  // fate answers without a change. Read from the document when one is
  // attached, so a batch the other device just closed sends none.
  const stopElsewhere = React.useCallback(async () => {
    if (!canDrive()) {
      return;
    }
    const held = documentBatch();
    const current = held === undefined ? readBatch() : held;
    if (
      current === null ||
      current.finalized ||
      isOwnBatch(current, judgedDeviceId())
    ) {
      return;
    }
    await Promise.all(
      current.entries.map(async (entry) => {
        const jobId = entryJobId(entry);
        try {
          await adapter.cancel(jobId);
        } catch (cause) {
          console.warn(
            "flow: a cancel for another device's run failed",
            jobId,
            cause
          );
        }
      })
    );
  }, [adapter, canDrive, documentBatch, judgedDeviceId, readBatch]);

  // Take over (sync spec §10): writes this device's id into the batch, then
  // drives it as its own, resuming every entry by its job id (a submit is
  // idempotent on its id, so a driver still alive sends no job twice). Its
  // write cannot name the batch, whose check would read another device's
  // batch under that id as taken over; it declines instead unless the batch
  // is still the one offered, same id, driver and `drivenAt`, so a driver
  // that wrote again keeps it. The write moves `drivenAt` and starts this
  // device's heartbeat by itself.
  const takeOver = React.useCallback(async () => {
    // Offered only to the tab that holds the canvas lock.
    const offered = takeOverOfferRef.current;
    if (offered === null) {
      return;
    }
    let taken: boolean;
    try {
      taken = await persistBatch((current) => current, null, {
        declines: (current) =>
          current === null ||
          current.batchId !== offered.batchId ||
          current.deviceId !== offered.deviceId ||
          current.drivenAt !== offered.drivenAt,
      });
    } catch {
      // The provider reports a failed save, and takes the write back.
      return;
    }
    if (!taken) {
      return;
    }
    // This device may have driven it before it was taken over from it.
    stoppedBatchIdsRef.current.delete(offered.batchId);
    if (batchRef.current?.finalized === true) {
      startObserverDispatch();
      return;
    }
    // Picked up as this device's own: the mount's pickup was spent on it as
    // another device's. Before the history hydrates, the hydration's pickup
    // does it.
    pickedUpRef.current = false;
    pickUpPending("Take over failed");
  }, [persistBatch, pickUpPending, startObserverDispatch]);

  const batch = readBatch();
  // Another device's batch is that device's to act on: its notices show
  // without their actions (sync spec §10).
  const othersBatch = batch !== null && !isOwnBatch(batch, judgedDeviceId());
  const observers: VideoObserverNotice[] =
    batch?.entries
      .filter((entry) => entry.state === "observing")
      .map((entry) => ({
        jobId: entry.execution.jobId,
        issue: entry.issue,
        // An image notice never holds the node: every one can be dismissed.
        canDismiss:
          !othersBatch &&
          (modality === "image" || entry.issue !== "fencing_missing"),
        canCheckAgain: !othersBatch && CHECK_AGAIN_ISSUES.has(entry.issue),
        canRetryResult: !othersBatch && entry.issue === "artifact_blocked",
      })) ?? [];
  // It shows as running elsewhere while open; Take over is offered for it
  // open, or finalized with notices that need a driver (they block deletion,
  // a video one Run too, and a device that is gone never acts on them).
  const elsewhereBatch =
    batch !== null &&
    othersBatch &&
    (!batch.finalized || batch.entries.length > 0)
      ? batch
      : null;
  const takeOverWatch: TakeOverWatch | null =
    elsewhereBatch === null
      ? null
      : {
          batchId: elsewhereBatch.batchId,
          deviceId: elsewhereBatch.deviceId,
          drivenAt: elsewhereBatch.drivenAt,
        };
  const canTakeOver =
    useTakeOverClock(legacyEnabled ? takeOverWatch : null, storage.sync, now) &&
    isWriter &&
    legacyEnabled;
  takeOverOfferRef.current = canTakeOver ? takeOverWatch : null;
  const elsewhere: MediaJobElsewhere | null =
    elsewhereBatch === null
      ? null
      : { running: !elsewhereBatch.finalized, canTakeOver };

  const hasActiveBatch = batch !== null && !batch.finalized;
  const progress: LlmBatchProgress | null =
    batch === null || batch.finalized
      ? null
      : {
          completed: batch.entries.filter(
            (entry) => entry.state === "settled" && entry.outcome === "ok"
          ).length,
          failed: batch.entries.filter(
            (entry) => entry.state === "settled" && entry.outcome === "failed"
          ).length,
          unresolved: batch.entries.filter(
            (entry) => entry.state === "observing"
          ).length,
          total: batch.total,
        };
  const blocksDeletion = batch !== null && batch.entries.length > 0;
  const blocksNewRun =
    modality !== "image" &&
    observers.some((observer) => MEDIA_RUN_BLOCKING_ISSUES.has(observer.issue));

  return {
    phase,
    error,
    stopError,
    localStopNotice,
    run,
    stop,
    dismiss,
    dismissError,
    checkAgain,
    retryResult,
    observers,
    hasActiveBatch,
    hasOpenDocumentBatch: () => {
      const held = documentBatch();
      return isOpenBatch(held === undefined ? readBatch() : held);
    },
    blocksDeletion,
    blocksNewRun: blocksNewRun && observers.length > 0,
    connection,
    warnings,
    catalogUnavailable,
    progress,
    elsewhere,
    stopElsewhere,
    takeOver,
  };
}

/** The registry chooses whether this node may negotiate a server controller. */
export function useMediaJobBatch(args: UseMediaJobBatchArgs) {
  const { media } = useFlowStorage();
  const generation = useServerGeneration({
    nodeId: args.nodeId,
    kind: args.generationKind ?? args.modality,
    transport: args.generation,
    notify: args.notify,
    projectMedia: args.projectMedia,
  });
  const legacy = useLegacyMediaJobBatch({
    ...args,
    legacyAllowed: generation.legacyAllowed,
    // Keep hydration stable during a stream loss so reopening does not
    // pick up a batch the mounted bridge runner is already driving.
    legacyEnabled: generation.legacyContinuing,
    watchLegacy: generation.watchMode,
  });
  const run = async (
    requested: MediaBatchRunInput,
    ticket: RunTicket = generation.capture(),
    admitted?: FinishCanvasActivity
  ): Promise<GenerationRunOutcome> => {
    if (ticket.signal.aborted || !generation.sameMode(ticket)) {
      return { ok: false, error: ABORTED_ERROR } satisfies NodeRunOutcome;
    }
    let input = requested;
    if (input.version === 2 && input.children !== undefined) {
      const prepared = prepareMediaSequence(
        input.modality,
        input.runCount,
        input.children
      );
      if (!prepared.ok) {
        return prepared;
      }
      if (ticket.mode === "legacy") {
        const mock = llmMockEnabled();
        const error = await checkLocalSequenceAssets(
          prepared.children,
          media.get
        );
        if (error) {
          return { ok: false, error };
        }
        if (ticket.signal.aborted || !generation.sameMode(ticket)) {
          return { ok: false, error: ABORTED_ERROR };
        }
        if (mock !== llmMockEnabled()) {
          return { ok: false, error: MOCK_MODE_CHANGED };
        }
      }
      input = { ...input, children: prepared.children };
    }
    if (ticket.mode === "legacy") {
      return await legacy.run(input, admitted);
    }
    if (
      ticket.mode !== "server" ||
      legacy.hasOpenDocumentBatch() ||
      generation.blocksNewRun
    ) {
      return {
        ok: false,
        error: "Server generation is unavailable on this canvas.",
      };
    }
    if (input.version !== 2) {
      return {
        ok: false,
        error:
          "This model requires an approved operation to run on the server.",
      };
    }
    const { manifest, assets } = input.input;
    if (
      requestBodyTooLarge(
        manifest,
        assets.map(({ ref }) => ref.size),
        input.maxRequestBytes
      )
    ) {
      return {
        ok: false,
        error: requestBodyTooLargeError(input.maxRequestBytes),
      };
    }
    return await generation.run(
      {
        ...input,
        gen:
          input.originals === undefined
            ? input.gen
            : { ...input.gen, inputMedia: input.originals },
      },
      ticket,
      admitted
    );
  };

  if (generation.legacyContinuing) {
    return { ...legacy, run, generation };
  }
  const phase: VideoJobPhase =
    generation.active?.progress.phase === "queued"
      ? "queued"
      : generation.hasActiveBatch
        ? "running"
        : "idle";
  const connection: MediaJobConnection =
    generation.mode === "blocked" && generation.hasActiveBatch
      ? "reconnecting"
      : "ok";
  const active = generation.active;
  const progress =
    active == null
      ? null
      : {
          completed: active.counts.delivered,
          failed:
            active.counts.failed + active.counts.empty + active.counts.canceled,
          unresolved: active.counts.attention,
          total: active.runs.length,
        };
  return {
    ...legacy,
    phase,
    connection,
    progress,
    generation,
    run,
    error: generation.recoveredModelError ?? legacy.error,
    stopError: generation.stopError,
    localStopNotice: null,
    stop: generation.stop,
    stopElsewhere: generation.stop,
    hasActiveBatch: generation.hasActiveBatch,
    blocksNewRun:
      generation.blocksNewRun || legacy.hasActiveBatch || legacy.blocksNewRun,
    blocksDeletion: generation.blocksDeletion || legacy.blocksDeletion,
    elsewhere: null,
    observers: generation.observers,
    checkAgain: (runId: string) => generation.action(runId, "check"),
    retryResult: (runId: string) => generation.action(runId, "retry-result"),
    dismiss: (runId: string) => generation.action(runId, "dismiss"),
  };
}
