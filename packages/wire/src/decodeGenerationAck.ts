import { decodeGenerationStop } from "./decodeGenerationCommand";
import {
  GENERATION_MAX_CHILDREN,
  GENERATION_MAX_SEQUENCE_CHILDREN,
} from "./generationProtocol";
import type {
  GenerationAck,
  GenerationAckExpectation,
  GenerationBatchProgress,
  GenerationDelivery,
  GenerationExecution,
  GenerationKind,
  GenerationOutput,
  GenerationRefusalReason,
  GenerationRefused,
  GenerationRunView,
} from "./generationTypes";
import {
  generationKindOfRunId,
  isGenerationHash,
  isGenerationTime,
  isGenerationUuid,
  isNonemptyString,
  isOpaqueLegacyVideoId,
  isSafeGenerationIndex,
  readGenerationTarget,
} from "./generationValidation";
import { isWireRecord } from "./isWireRecord";
import { summarizeGenerationRuns } from "./summarizeGenerationRuns";

const EXECUTION: ReadonlySet<unknown> = new Set<GenerationExecution>([
  "waiting",
  "executing",
  "succeeded",
  "failed",
  "canceled",
  "submission_unknown",
  "result_unknown",
]);
const OUTPUT: ReadonlySet<unknown> = new Set<GenerationOutput>([
  "pending",
  "storing",
  "ready",
  "blocked",
  "invalid",
  "missing",
]);
const DELIVERY: ReadonlySet<unknown> = new Set<GenerationDelivery>([
  "pending",
  "blocked",
  "delivered",
  "empty",
  "discarded",
  "target_gone",
]);
const REFUSAL: ReadonlySet<unknown> = new Set<GenerationRefusalReason>([
  "node_busy",
  "target_missing",
  "target_changed",
  "history_unreadable",
  "contract_changed",
  "invalid_submission",
  "access_refused",
]);
const FINAL_OUTCOMES: ReadonlySet<unknown> = new Set<
  Extract<GenerationBatchProgress, { phase: "finalized" }>["outcome"]
>(["complete", "partial", "failed", "canceled", "attention"]);

function isProgress(value: unknown): value is GenerationBatchProgress {
  return (
    isWireRecord(value, ["phase", "outcome", "cursor", "stopped"]) &&
    (value.phase === "finalized"
      ? FINAL_OUTCOMES.has(value.outcome) &&
        (value.stopped === undefined || value.stopped === true) &&
        (value.cursor === undefined ||
          value.cursor === null ||
          (isWireRecord(value.cursor, ["runId", "finalizedAt"]) &&
            isNonemptyString(value.cursor.runId) &&
            isGenerationTime(value.cursor.finalizedAt)))
      : (value.phase === "queued" ||
          value.phase === "running" ||
          value.phase === "stopping") &&
        value.outcome === undefined &&
        value.cursor === undefined &&
        value.stopped === undefined)
  );
}

function isRun(
  value: unknown,
  kind: GenerationKind,
  launchIndex: number,
  legacy: boolean
): value is GenerationRunView {
  return (
    isWireRecord(value, [
      "runId",
      "launchIndex",
      "execution",
      "output",
      "delivery",
      "notice",
      "history",
      "resultHash",
      "diagnostic",
    ]) &&
    (generationKindOfRunId(value.runId) === kind ||
      (legacy && kind === "video" && isOpaqueLegacyVideoId(value.runId))) &&
    value.launchIndex === launchIndex &&
    EXECUTION.has(value.execution) &&
    OUTPUT.has(value.output) &&
    DELIVERY.has(value.delivery) &&
    (value.notice === "none" ||
      value.notice === "open" ||
      value.notice === "dismissed" ||
      (value.notice === "resolved" &&
        (value.delivery === "delivered" || value.delivery === "empty"))) &&
    (value.resultHash === undefined || isGenerationHash(value.resultHash)) &&
    (value.diagnostic === undefined || isNonemptyString(value.diagnostic)) &&
    (value.history === undefined
      ? value.delivery !== "delivered"
      : value.delivery === "delivered" &&
        value.execution === "succeeded" &&
        value.output === "ready" &&
        isWireRecord(value.history, ["versionId", "number"]) &&
        value.history.versionId === value.runId &&
        isSafeGenerationIndex(value.history.number) &&
        value.history.number > 0)
  );
}

function decodeAck(value: unknown): GenerationAck | null {
  const base = ["status", "outcome", "batchId", "revision"];
  const targetFields = ["target", "digest"];
  const acceptedFields = ["acceptedAt", "runs", "progress", "counts"];
  if (
    !(
      isWireRecord(value, [
        ...base,
        ...targetFields,
        ...acceptedFields,
        "acceptedStoreId",
        "recovery",
        "reason",
        "activeBatchId",
        "receipt",
        "runIds",
      ]) &&
      isGenerationUuid(value.batchId) &&
      isSafeGenerationIndex(value.revision) &&
      value.revision > 0
    )
  ) {
    return null;
  }
  const { batchId, revision, status, outcome } = value;
  if (status !== "existing" && outcome !== undefined) {
    return null;
  }
  if (
    status === "prevented" ||
    (status === "existing" && outcome === "prevented")
  ) {
    const stop = decodeGenerationStop({ version: 1, runIds: value.runIds });
    if (!(stop && isWireRecord(value, [...base, "runIds"]))) {
      return null;
    }
    const prevented = { batchId, revision, runIds: stop.runIds };
    return status === "existing"
      ? { status, outcome: "prevented", ...prevented }
      : { status, ...prevented };
  }

  const { target: rawTarget, digest } = value;
  const target = isWireRecord(rawTarget, [
    "canvasId",
    "nodeId",
    "kind",
    "incarnation",
  ])
    ? readGenerationTarget(rawTarget)
    : null;
  if (
    !target ||
    typeof digest !== "string" ||
    !digest.startsWith("sha256:") ||
    !isGenerationHash(digest.slice(7))
  ) {
    return null;
  }
  const identity = { batchId, revision, target, digest };
  if (
    status === "refused" ||
    (status === "existing" && outcome === "refused")
  ) {
    if (
      !(
        isWireRecord(value, [
          ...base,
          ...targetFields,
          "reason",
          "receipt",
          "activeBatchId",
        ]) &&
        isRefusal(value.reason) &&
        isNonemptyString(value.receipt)
      )
    ) {
      return null;
    }
    const { activeBatchId, reason, receipt } = value;
    const refusal = { ...identity, receipt };
    let refused: GenerationRefused;
    if (reason === "node_busy") {
      if (!isGenerationUuid(activeBatchId) || activeBatchId === batchId) {
        return null;
      }
      refused = { ...refusal, reason, activeBatchId };
    } else {
      if (activeBatchId !== undefined) {
        return null;
      }
      refused = { ...refusal, reason };
    }
    return status === "existing"
      ? { status, outcome: "refused", ...refused }
      : { status, ...refused };
  }
  const recovering = status === "existing" && outcome === "recovery";
  if (
    !(
      recovering ||
      status === "accepted" ||
      (status === "existing" && outcome === "accepted")
    )
  ) {
    return null;
  }
  const { acceptedStoreId, acceptedAt, progress, recovery } = value;
  if (
    !(
      isWireRecord(value, [
        ...base,
        ...targetFields,
        ...acceptedFields,
        recovering ? "recovery" : "acceptedStoreId",
      ]) &&
      isGenerationTime(acceptedAt) &&
      isProgress(progress) &&
      (status !== "accepted" || progress.phase === "queued") &&
      Array.isArray(value.runs) &&
      value.runs.length >= 1 &&
      value.runs.length <=
        (target.kind === "image" || target.kind === "video"
          ? GENERATION_MAX_SEQUENCE_CHILDREN
          : GENERATION_MAX_CHILDREN)
    )
  ) {
    return null;
  }
  const runs: GenerationRunView[] = [];
  const ids = new Set<string>();
  for (const run of value.runs) {
    if (
      !isRun(run, target.kind, runs.length, recovery === "legacy_handoff") ||
      ids.has(run.runId)
    ) {
      return null;
    }
    runs.push(run);
    ids.add(run.runId);
  }
  const summary = summarizeGenerationRuns(runs, progress.phase, target.kind);
  const cursor = progress.phase === "finalized" ? progress.cursor : null;
  const rawCounts = value.counts;
  if (
    !summary ||
    progress.outcome !== summary.outcome ||
    (cursor != null &&
      (cursor.finalizedAt < acceptedAt ||
        !runs.some(
          ({ runId, delivery }) =>
            runId === cursor.runId && delivery === "delivered"
        ))) ||
    !isWireRecord(rawCounts, Object.keys(summary.counts)) ||
    !Object.entries(summary.counts).every(
      ([key, count]) => rawCounts[key] === count
    )
  ) {
    return null;
  }
  const observation = {
    ...identity,
    acceptedAt,
    runs,
    progress,
    counts: summary.counts,
  };
  if (recovering) {
    return (recovery === "accepted_store_identity_unusable" ||
      recovery === "legacy_handoff") &&
      progress.phase !== "queued" &&
      runs.every(({ execution }) => execution !== "waiting")
      ? { status, outcome, recovery, ...observation }
      : null;
  }
  if (!isGenerationUuid(acceptedStoreId)) {
    return null;
  }
  const accepted = { ...observation, acceptedStoreId };
  return status === "existing"
    ? { status, outcome: "accepted", ...accepted }
    : { status, ...accepted };
}

function isRefusal(value: unknown): value is GenerationRefusalReason {
  return REFUSAL.has(value);
}

function matchesIntent(
  reply: GenerationAck,
  expected: GenerationAckExpectation
): boolean {
  if (
    reply.batchId !== expected.batchId ||
    "recovery" in reply ||
    ("acceptedStoreId" in reply &&
      reply.acceptedStoreId !== expected.firstAttemptStoreId)
  ) {
    return false;
  }
  const ids =
    "runs" in reply
      ? reply.runs.map((run) => run.runId)
      : "runIds" in reply
        ? reply.runIds
        : undefined;
  if (
    ids &&
    (ids.length !== expected.runIds.length ||
      ids.some((id, index) => id !== expected.runIds[index]))
  ) {
    return false;
  }
  if ("target" in reply) {
    const { target, digest } = reply;
    return (
      digest === expected.digest &&
      target.canvasId === expected.target.canvasId &&
      target.nodeId === expected.target.nodeId &&
      target.kind === expected.target.kind &&
      target.incarnation.client === expected.target.incarnation.client &&
      target.incarnation.clock === expected.target.incarnation.clock
    );
  }
  return true;
}

/** Supply the frozen intent before using a PUT or same-ID read reply to settle a submit. */
export function decodeGenerationAck(
  value: unknown,
  expected?: GenerationAckExpectation
): GenerationAck | null {
  const reply = decodeAck(value);
  return reply && (!expected || matchesIntent(reply, expected)) ? reply : null;
}
