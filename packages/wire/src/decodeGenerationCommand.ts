import { STORED_MEDIA_TYPES } from "./constants";
import { decodeGenerationDraft } from "./decodeGenerationDraft";
import {
  GENERATION_MAX_CHILDREN,
  GENERATION_MAX_SEQUENCE_CHILDREN,
  GENERATION_PROTOCOL,
} from "./generationProtocol";
import type {
  GenerationActionCommand,
  GenerationChild,
  GenerationKind,
  GenerationPut,
  GenerationStop,
} from "./generationTypes";
import {
  generationKindOfRunId,
  isGenerationHash,
  isGenerationTime,
  isGenerationUuid,
  isNonemptyString,
  isOpaqueLegacyVideoId,
  readGenerationTarget,
} from "./generationValidation";
import { isReplaceGenerationChild } from "./isReplaceGenerationChild";
import { isSubmissionManifest } from "./isSubmissionManifest";
import { isWireRecord } from "./isWireRecord";

const OUTPUT_MIMES: readonly string[] = STORED_MEDIA_TYPES;

function decodeChild(
  value: unknown,
  launchIndex: number,
  kind: GenerationKind
): GenerationChild | null {
  if (
    !(
      isWireRecord(value, [
        "runId",
        "launchIndex",
        "submission",
        "assets",
        "gen",
        "originals",
        "requirements",
      ]) &&
      typeof value.runId === "string" &&
      generationKindOfRunId(value.runId) === kind &&
      value.launchIndex === launchIndex &&
      isSubmissionManifest(value.submission) &&
      value.submission.outputModality === kind &&
      value.submission.conversation === undefined &&
      Array.isArray(value.originals) &&
      value.originals.every(isGenerationHash) &&
      isWireRecord(value.requirements, ["outputMime"])
    )
  ) {
    return null;
  }
  const { outputMime } = value.requirements;
  if (
    outputMime !== undefined &&
    !(
      typeof outputMime === "string" &&
      OUTPUT_MIMES.includes(outputMime) &&
      (outputMime.startsWith(`${kind}/`) ||
        (kind === "model" && outputMime === "application/vnd.autodesk.fbx"))
    )
  ) {
    return null;
  }
  const submission = value.submission;
  const replace = submission.inputs.some((input) =>
    input.inputKey.startsWith("replace:")
  );
  const indexes = new Set<string>();
  for (const input of value.submission.inputs) {
    if ("fileIndex" in input) {
      indexes.add(String(input.fileIndex));
    }
  }
  if (!isWireRecord(value.assets, [...indexes])) {
    return null;
  }
  const assets: Record<string, string> = {};
  for (const index of indexes) {
    const hash = value.assets[index];
    if (!(Object.hasOwn(value.assets, index) && isGenerationHash(hash))) {
      return null;
    }
    assets[index] = hash;
  }
  const gen = decodeGenerationDraft(
    value.gen,
    submission,
    assets,
    value.originals
  );
  const requirements = outputMime === undefined ? {} : { outputMime };
  if (
    !gen ||
    (replace &&
      !isReplaceGenerationChild({
        gen,
        originals: value.originals,
        requirements,
        submission,
      }))
  ) {
    return null;
  }
  return {
    runId: value.runId,
    launchIndex,
    submission: structuredClone(submission),
    assets,
    gen,
    originals: [...value.originals],
    requirements,
  };
}

export function decodeGenerationPut(value: unknown): GenerationPut | null {
  if (
    !(
      isWireRecord(value, [
        "version",
        "batchId",
        "firstAttemptStoreId",
        "canvasId",
        "nodeId",
        "incarnation",
        "kind",
        "startedAt",
        "timeZone",
        "children",
      ]) &&
      value.version === GENERATION_PROTOCOL &&
      isGenerationUuid(value.batchId) &&
      isGenerationUuid(value.firstAttemptStoreId) &&
      isGenerationTime(value.startedAt) &&
      isNonemptyString(value.timeZone) &&
      Array.isArray(value.children) &&
      value.children.length >= 1 &&
      value.children.length <= GENERATION_MAX_SEQUENCE_CHILDREN
    )
  ) {
    return null;
  }
  const target = readGenerationTarget(value);
  if (!target) {
    return null;
  }
  const children: GenerationChild[] = [];
  const runIds = new Set<string>();
  for (const rawChild of value.children) {
    const child = decodeChild(rawChild, children.length, target.kind);
    if (
      !child ||
      runIds.has(child.runId) ||
      (value.children.length > GENERATION_MAX_CHILDREN &&
        child.gen.sequence === undefined)
    ) {
      return null;
    }
    children.push(child);
    runIds.add(child.runId);
  }
  return {
    ...target,
    version: GENERATION_PROTOCOL,
    batchId: value.batchId,
    firstAttemptStoreId: value.firstAttemptStoreId,
    startedAt: value.startedAt,
    // Fingerprint the captured token. The formatter handles unsupported zones.
    timeZone: value.timeZone,
    children,
  };
}

export function decodeGenerationStop(value: unknown): GenerationStop | null {
  if (
    !(
      isWireRecord(value, ["version", "runIds"]) &&
      value.version === GENERATION_PROTOCOL &&
      Array.isArray(value.runIds) &&
      value.runIds.length >= 1 &&
      value.runIds.length <= GENERATION_MAX_SEQUENCE_CHILDREN
    )
  ) {
    return null;
  }
  const kind = generationKindOfRunId(value.runIds[0]);
  if (
    value.runIds.length > GENERATION_MAX_CHILDREN &&
    kind !== "image" &&
    kind !== "video"
  ) {
    return null;
  }
  const ids = new Set<string>();
  for (const id of value.runIds) {
    if (
      typeof id !== "string" ||
      kind === null ||
      generationKindOfRunId(id) !== kind ||
      ids.has(id)
    ) {
      return null;
    }
    ids.add(id);
  }
  return { version: GENERATION_PROTOCOL, runIds: [...ids] };
}

export function decodeGenerationAction(
  value: unknown
): GenerationActionCommand | null {
  if (
    !(
      isWireRecord(value, ["commandId", "runId", "action"]) &&
      isGenerationUuid(value.commandId) &&
      typeof value.runId === "string" &&
      (generationKindOfRunId(value.runId) !== null ||
        isOpaqueLegacyVideoId(value.runId)) &&
      (value.action === "check" ||
        value.action === "retry-result" ||
        value.action === "dismiss")
    )
  ) {
    return null;
  }
  return {
    commandId: value.commandId,
    runId: value.runId,
    action: value.action,
  };
}
