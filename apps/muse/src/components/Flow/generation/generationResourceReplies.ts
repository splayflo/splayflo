import { isRecord } from "@splayflo/flow";
import {
  type GenerationAudioTakeSet,
  isGenerationAudioTakeSet,
} from "@splayflo/sync";
import {
  decodeGenerationAction,
  decodeGenerationStop,
  decodeJobKey,
  GENERATION_OUTBOX_CAPABILITY,
  GENERATION_PROTOCOL,
  type GenerationActionCommand,
  type GenerationAttentionEntry,
  type GenerationCapability,
  type GenerationDelivery,
  type GenerationExecution,
  type GenerationOutput,
  type GenerationTextSnapshot,
  isClientAudioJobId,
} from "@splayflo/wire";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXECUTION = new Set<unknown>([
  "waiting",
  "executing",
  "succeeded",
  "failed",
  "canceled",
  "submission_unknown",
  "result_unknown",
] satisfies GenerationExecution[]);
const OUTPUT = new Set<unknown>([
  "pending",
  "storing",
  "ready",
  "blocked",
  "invalid",
  "missing",
] satisfies GenerationOutput[]);
const DELIVERY = new Set<unknown>([
  "pending",
  "blocked",
  "delivered",
  "empty",
  "discarded",
  "target_gone",
] satisfies GenerationDelivery[]);

export function isGenerationId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isTextRunId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("tj_") &&
    isGenerationId(value.slice(3))
  );
}

export function isGenerationCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function hasGenerationFields(
  value: unknown,
  fields: readonly string[]
): value is Record<string, unknown> {
  return (
    isRecord(value) && Object.keys(value).every((key) => fields.includes(key))
  );
}

export function readGenerationCapability(
  value: unknown
): GenerationCapability | undefined {
  if (
    hasGenerationFields(value, [
      "protocol",
      "mode",
      "minimumMutationProtocol",
      "minimumOutboxCapability",
    ]) &&
    value.protocol === GENERATION_PROTOCOL &&
    (value.mode === "bridge" || value.mode === "server") &&
    (value.minimumMutationProtocol === undefined ||
      value.minimumMutationProtocol === GENERATION_PROTOCOL) &&
    (value.minimumOutboxCapability === undefined ||
      value.minimumOutboxCapability === GENERATION_OUTBOX_CAPABILITY)
  ) {
    return {
      protocol: value.protocol,
      mode: value.mode,
      ...(value.minimumMutationProtocol === undefined
        ? {}
        : { minimumMutationProtocol: value.minimumMutationProtocol }),
      ...(value.minimumOutboxCapability === undefined
        ? {}
        : { minimumOutboxCapability: value.minimumOutboxCapability }),
    };
  }
}

export type GenerationActionReceipt = GenerationActionCommand & {
  status: "action";
  batchId: string;
  receipt: string;
};

export function isGenerationActionReceipt(
  value: unknown
): value is GenerationActionReceipt {
  return (
    hasGenerationFields(value, [
      "status",
      "batchId",
      "commandId",
      "runId",
      "action",
      "receipt",
    ]) &&
    value.status === "action" &&
    isGenerationId(value.batchId) &&
    typeof value.receipt === "string" &&
    value.receipt.trim().length > 0 &&
    decodeGenerationAction({
      commandId: value.commandId,
      runId: value.runId,
      action: value.action,
    }) !== null
  );
}

export function isGenerationTextSnapshot(
  value: unknown
): value is GenerationTextSnapshot {
  if (
    !(
      hasGenerationFields(value, [
        "batchId",
        "runId",
        "epoch",
        "sequence",
        "text",
        "reasoning",
        "execution",
        "history",
      ]) &&
      isGenerationId(value.batchId) &&
      isTextRunId(value.runId) &&
      isGenerationId(value.epoch) &&
      isGenerationCounter(value.sequence)
    ) ||
    typeof value.text !== "string" ||
    typeof value.reasoning !== "string" ||
    !EXECUTION.has(value.execution)
  ) {
    return false;
  }
  const { history } = value;
  return (
    history === undefined ||
    (value.execution === "succeeded" &&
      hasGenerationFields(history, ["versionId", "number"]) &&
      history.versionId === value.runId &&
      isGenerationCounter(history.number) &&
      history.number > 0)
  );
}

export type { GenerationAttentionEntry } from "@splayflo/wire";

export type GenerationAttentionPage = {
  entries: GenerationAttentionEntry[];
  next: string | null;
};

function isAttentionAudioTakes(
  value: unknown
): value is GenerationAudioTakeSet {
  return (
    isGenerationAudioTakeSet(value) &&
    hasGenerationFields(value, ["taskId", "primaryTrackId", "slots"]) &&
    value.slots.every(
      (slot) =>
        hasGenerationFields(slot, [
          "position",
          "trackId",
          "title",
          "diagnostic",
          "status",
          "media",
        ]) &&
        (slot.status !== "ready" ||
          hasGenerationFields(slot.media, [
            "kind",
            "assetId",
            "name",
            "mime",
            "size",
            "durationMs",
          ]))
    )
  );
}

function isAttentionEntry(value: unknown): value is GenerationAttentionEntry {
  return (
    hasGenerationFields(value, [
      "batchId",
      "runId",
      "execution",
      "output",
      "delivery",
      "diagnostic",
      "recoveryDiagnostic",
      "canCheckAgain",
      "canRetryResult",
      "audioTakes",
    ]) &&
    isGenerationId(value.batchId) &&
    decodeGenerationStop({
      version: GENERATION_PROTOCOL,
      runIds: [value.runId],
    }) !== null &&
    EXECUTION.has(value.execution) &&
    OUTPUT.has(value.output) &&
    DELIVERY.has(value.delivery) &&
    (value.diagnostic === null || typeof value.diagnostic === "string") &&
    (value.recoveryDiagnostic === null ||
      typeof value.recoveryDiagnostic === "string") &&
    (value.canCheckAgain === undefined ||
      typeof value.canCheckAgain === "boolean") &&
    (value.canRetryResult === undefined ||
      typeof value.canRetryResult === "boolean") &&
    (value.audioTakes === undefined ||
      (typeof value.runId === "string" &&
        isClientAudioJobId(value.runId) &&
        isAttentionAudioTakes(value.audioTakes)))
  );
}

export function isGenerationAttentionPage(
  value: unknown
): value is GenerationAttentionPage {
  if (
    !(
      hasGenerationFields(value, ["entries", "next"]) &&
      Array.isArray(value.entries)
    ) ||
    value.entries.length > 100
  ) {
    return false;
  }
  let previous: string | undefined;
  for (const entry of value.entries) {
    if (
      !isAttentionEntry(entry) ||
      (previous !== undefined && previous >= entry.runId)
    ) {
      return false;
    }
    previous = entry.runId;
  }
  return (
    value.next === null ||
    (typeof value.next === "string" &&
      previous !== undefined &&
      decodeJobKey(value.next) === previous)
  );
}
