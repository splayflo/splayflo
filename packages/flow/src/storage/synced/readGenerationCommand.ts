import {
  decodeGenerationAck,
  decodeGenerationAction,
  decodeGenerationPut,
  type GenerationAccepted,
  MODEL3D_CREATION_REVISION,
} from "@splayflo/wire";
import { isMediaHash } from "@/storage/local/media/isMediaHash";
import { isRecord } from "@/utils/isRecord";
import type {
  GenerationCommand,
  GenerationIntent,
  GenerationObservation,
} from "./types";

const UNBOUND_GENERATION_STORE = "00000000-0000-0000-0000-000000000000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function readGenerationIntent(value: unknown): GenerationIntent | null {
  if (!isRecord(value)) {
    return null;
  }
  const bound = decodeGenerationPut({
    ...value,
    firstAttemptStoreId: UNBOUND_GENERATION_STORE,
  });
  if (bound === null) {
    return null;
  }
  const { firstAttemptStoreId: _, ...intent } = bound;
  return intent;
}

export function readAcceptedGeneration(
  value: unknown
): GenerationAccepted | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    batchId,
    revision,
    target,
    digest,
    acceptedStoreId,
    acceptedAt,
    runs,
    progress,
    counts,
  } = value;
  const reply = decodeGenerationAck({
    status: "existing",
    outcome: "accepted",
    batchId,
    revision,
    target,
    digest,
    acceptedStoreId,
    acceptedAt,
    runs,
    progress,
    counts,
  });
  if (reply?.status !== "existing" || reply.outcome !== "accepted") {
    return null;
  }
  const { status: _, outcome: _outcome, ...accepted } = reply;
  return accepted;
}

export function generationAssetIds(
  intent: GenerationIntent | GenerationObservation
): string[] {
  const ids =
    "children" in intent
      ? intent.children.flatMap(({ assets, originals }) => [
          ...Object.values(assets),
          ...originals,
        ])
      : intent.runs.flatMap(({ resultHash }) =>
          resultHash === undefined ? [] : [resultHash]
        );
  return [...new Set(ids)];
}

export function readGenerationObservation(
  value: unknown
): GenerationObservation | null {
  if (!(isRecord(value) && Object.hasOwn(value, "recovery"))) {
    return readAcceptedGeneration(value);
  }
  const reply = decodeGenerationAck({
    ...value,
    status: "existing",
    outcome: "recovery",
  });
  if (reply?.status !== "existing" || reply.outcome !== "recovery") {
    return null;
  }
  const { status: _status, outcome: _outcome, ...observation } = reply;
  return observation;
}

export function readGenerationAssetIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const hashes = new Set<string>();
  for (const hash of value) {
    if (typeof hash !== "string" || !isMediaHash(hash) || hashes.has(hash)) {
      return null;
    }
    hashes.add(hash);
  }
  return [...hashes];
}

export function isGenerationStoreId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isFirstAttempt(
  value: unknown
): value is NonNullable<GenerationCommand["firstAttempt"]> {
  return (
    isRecord(value) && isGenerationStoreId(value.storeId) && isCounter(value.at)
  );
}

/** Refuse unreadable commands before they can be transmitted or replaced. */
export function readGenerationCommand(value: unknown): GenerationCommand {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.personId !== "string" ||
    typeof value.world !== "string" ||
    typeof value.batchId !== "string" ||
    !isCounter(value.revision) ||
    value.revision === 0 ||
    !(value.firstAttempt === null || isFirstAttempt(value.firstAttempt)) ||
    !isCounter(value.failures) ||
    !(value.retryAt === null || isCounter(value.retryAt)) ||
    !(
      value.lastDiagnostic === null || typeof value.lastDiagnostic === "string"
    ) ||
    (value.missingFromStore !== undefined &&
      !(
        isFirstAttempt(value.firstAttempt) &&
        isGenerationStoreId(value.missingFromStore) &&
        value.missingFromStore !== value.firstAttempt.storeId &&
        (value.operation === "submit" || value.operation === "stop") &&
        value.lastDiagnostic === "store_reset" &&
        value.retryAt === null
      ))
  ) {
    throw new Error("Unreadable generation command in the device database");
  }
  const state = {
    version: value.version,
    personId: value.personId,
    world: value.world,
    batchId: value.batchId,
    revision: value.revision,
    firstAttempt: value.firstAttempt,
    failures: value.failures,
    retryAt: value.retryAt,
    lastDiagnostic: value.lastDiagnostic,
    ...(typeof value.missingFromStore === "string"
      ? { missingFromStore: value.missingFromStore }
      : {}),
  } satisfies Omit<GenerationCommand, "operation" | "intent" | "assetIds">;
  const draft =
    value.operation === "action" ? null : readGenerationIntent(value.intent);
  const stopIntent =
    draft ??
    (value.operation === "stop"
      ? readGenerationObservation(value.intent)
      : null);
  const actionIntent =
    value.operation === "action"
      ? readGenerationObservation(value.intent)
      : null;
  const intent = stopIntent ?? actionIntent;
  const requiredAssets = intent === null ? [] : generationAssetIds(intent);
  const assetIds = readGenerationAssetIds(value.assetIds);
  if (
    assetIds === null ||
    requiredAssets.some((id, index) => id !== assetIds[index]) ||
    (value.operation === "submit" && assetIds.length !== requiredAssets.length)
  ) {
    throw new Error(
      "Unreadable generation asset references in the device database"
    );
  }
  if (value.operation === "submit" && draft?.batchId === state.batchId) {
    const marker = value.model3dCreationRevision;
    if (marker === undefined) {
      return { ...state, assetIds, operation: "submit", intent: draft };
    }
    if (draft.kind === "model" && marker === MODEL3D_CREATION_REVISION) {
      return {
        ...state,
        assetIds,
        operation: "submit",
        intent: draft,
        model3dCreationRevision: marker,
      };
    }
    throw new Error("Unreadable 3D Model creation revision");
  }
  if (value.operation === "stop" && stopIntent?.batchId === state.batchId) {
    return { ...state, assetIds, operation: "stop", intent: stopIntent };
  }
  if (value.operation === "action" && actionIntent?.batchId === state.batchId) {
    const action = decodeGenerationAction(value.action);
    if (
      action &&
      actionIntent.runs.some(({ runId }) => runId === action.runId) &&
      (value.retryStoreId === undefined ||
        (isFirstAttempt(value.firstAttempt) &&
          isGenerationStoreId(value.retryStoreId) &&
          value.retryStoreId !== value.firstAttempt.storeId))
    ) {
      return {
        ...state,
        assetIds,
        operation: "action",
        intent: actionIntent,
        action,
        ...(typeof value.retryStoreId === "string"
          ? { retryStoreId: value.retryStoreId }
          : {}),
      };
    }
  }
  throw new Error("Unreadable generation intent in the device database");
}
