import {
  GENERATION_BRIDGE_PROTOCOL,
  type GenerationAccepted,
  type GenerationAck,
  type GenerationRecovery,
  type GenerationRunView,
  type GenerationTarget,
  generationRunNeedsAttention,
  isGenerationUuid,
  summarizeGenerationRuns,
} from "@splayflo/wire";
import type { createGenerationStore } from "./createGenerationStore";
import {
  isSunoGenerationOutput,
  sunoAudioNeedsAttention,
} from "./sunoRunAudio";
import type { GenerationOwner } from "./types";

type Store = ReturnType<typeof createGenerationStore>;
type Batch = NonNullable<ReturnType<Store["getBatch"]>>;
type Run = NonNullable<ReturnType<Store["getRun"]>>;

export function targetOfBatch(batch: Batch): GenerationTarget | null {
  const { canvasId, nodeId, kind, incarnationClient, incarnationClock } = batch;
  return canvasId === null ||
    nodeId === null ||
    kind === null ||
    incarnationClient === null ||
    incarnationClock === null
    ? null
    : {
        canvasId,
        nodeId,
        kind,
        incarnation: { client: incarnationClient, clock: incarnationClock },
      };
}

export function readGenerationRunView(
  run: Run,
  priorAttention = false,
  forAttention = false
): GenerationRunView {
  const {
    runId,
    launchIndex,
    execution,
    output,
    delivery,
    result,
    deliveryReceipt,
  } = run;
  const suno =
    isSunoGenerationOutput(run.outputDecoder) ||
    run.diagnostic === "suno_result_expired";
  let notice: GenerationRunView["notice"] = "none";
  if (
    (suno || run.kind === "audio") &&
    priorAttention &&
    delivery === "delivered"
  ) {
    // The historic batch receipt uses resolved even while a sibling needs attention.
    notice = "resolved";
  } else if (
    generationRunNeedsAttention(run) ||
    (forAttention &&
      run.delivery === "delivered" &&
      sunoAudioNeedsAttention(run.sunoAudio))
  ) {
    notice = run.noticeDismissedAt === null ? "open" : "dismissed";
  } else if (
    priorAttention &&
    (suno || run.diagnostic !== null || run.recoveryDiagnostic !== null)
  ) {
    if (delivery === "delivered" || delivery === "empty") {
      notice = "resolved";
    } else if (execution === "succeeded" && delivery === "pending") {
      notice = "open";
    }
  }
  const knownDiagnostic = run.recoveryDiagnostic ?? run.diagnostic;
  const diagnostic = suno
    ? execution === "submission_unknown" && run.providerJobId === null
      ? "suno_submission_unknown"
      : (run.sunoAudio?.attachmentBlocked ??
        run.sunoAudio?.diagnostic ??
        (delivery === "delivered" && !priorAttention ? null : knownDiagnostic))
    : knownDiagnostic;
  return {
    runId,
    launchIndex,
    execution,
    output,
    delivery,
    notice,
    ...(diagnostic === null ? {} : { diagnostic }),
    ...(result?.kind === "media" ? { resultHash: result.hash } : {}),
    ...(deliveryReceipt?.status === "delivered"
      ? {
          history: {
            versionId: deliveryReceipt.versionId,
            number: deliveryReceipt.number,
          },
        }
      : {}),
  };
}

export function readAcceptedGeneration(
  store: Store,
  owner: GenerationOwner,
  batch: Batch
): GenerationAccepted | GenerationRecovery {
  const {
    batchId,
    revision,
    digest,
    acceptedStoreId,
    acceptedAt,
    phase,
    stopRequestedAt,
    finalizationReceipt,
  } = batch;
  const target = targetOfBatch(batch);
  if (!(target && digest) || acceptedAt === null || phase === null) {
    throw new Error("Unreadable accepted generation");
  }
  const runs = store
    .listRuns(owner, batchId)
    .map((run) =>
      readGenerationRunView(run, finalizationReceipt?.outcome === "attention")
    );
  const summary = summarizeGenerationRuns(runs, phase, target.kind);
  const outcome = finalizationReceipt?.outcome;
  if (summary === null || summary.outcome !== outcome) {
    throw new Error("Inconsistent generation progress");
  }
  let progress: GenerationAccepted["progress"];
  if (phase === "finalized") {
    if (!finalizationReceipt) {
      throw new Error("Finalized generation has no outcome");
    }
    const { cursorRunId, at } = finalizationReceipt;
    progress = {
      phase,
      outcome: finalizationReceipt.outcome,
      cursor:
        cursorRunId === null ? null : { runId: cursorRunId, finalizedAt: at },
      ...(stopRequestedAt === null
        ? {}
        : ({ stopped: true } satisfies { stopped: true })),
    };
  } else {
    progress = { phase };
  }
  const observation = {
    batchId,
    revision,
    target,
    digest,
    acceptedAt,
    runs,
    progress,
    counts: summary.counts,
  };
  if (batch.protocol === GENERATION_BRIDGE_PROTOCOL) {
    return { ...observation, recovery: "legacy_handoff" };
  }
  return isGenerationUuid(acceptedStoreId)
    ? { ...observation, acceptedStoreId }
    : { ...observation, recovery: "accepted_store_identity_unusable" };
}

export function readGenerationBatchView(
  store: Store,
  owner: GenerationOwner,
  batch: Batch,
  existing: boolean
): GenerationAck {
  const { batchId, revision, status, digest } = batch;
  if (status === "prevented") {
    const reply = {
      batchId,
      revision,
      runIds: store.listRuns(owner, batchId).map(({ runId }) => runId),
    };
    return existing
      ? { status: "existing", outcome: "prevented", ...reply }
      : { status, ...reply };
  }
  if (status === "refused") {
    const target = targetOfBatch(batch);
    const receipt = batch.refusalReceipt;
    if (!(target && digest && receipt)) {
      throw new Error("Unreadable generation refusal");
    }
    const reply = {
      batchId,
      revision,
      target,
      digest,
      receipt: receipt.receipt,
      ...(receipt.reason === "node_busy"
        ? { reason: receipt.reason, activeBatchId: receipt.activeBatchId }
        : { reason: receipt.reason }),
    };
    return existing
      ? { status: "existing", outcome: "refused", ...reply }
      : { status, ...reply };
  }
  const reply = readAcceptedGeneration(store, owner, batch);
  if ("recovery" in reply) {
    return { status: "existing", outcome: "recovery", ...reply };
  }
  return existing
    ? { status: "existing", outcome: "accepted", ...reply }
    : { status, ...reply };
}
