import { canonicalJson } from "./digestGenerationPut";
import { GENERATION_SETTING_TYPES } from "./generationSettingTypes";
import type {
  GenerationInputRef,
  GenerationKind,
  GenerationWireDraft,
} from "./generationTypes";
import { isGenerationHash, isNonemptyString } from "./generationValidation";
import { isGenerationSequenceTag } from "./isGenerationSequenceTag";
import { isResolvedSetting } from "./isResolvedSetting";
import { isSubmissionManifest } from "./isSubmissionManifest";
import { isWireRecord } from "./isWireRecord";
import type { SubmissionManifest } from "./operationSubmission";

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function readRef(
  value: unknown,
  legacyImage: boolean
): GenerationInputRef | null {
  if (
    !(
      isWireRecord(value, [
        "assetId",
        "mime",
        "size",
        "name",
        "kind",
        "width",
        "height",
        "durationMs",
      ]) &&
      isGenerationHash(value.assetId) &&
      isNonemptyString(value.mime) &&
      positive(value.size) &&
      Number.isSafeInteger(value.size) &&
      typeof value.name === "string"
    )
  ) {
    return null;
  }

  const { assetId, mime, size, name, width, height, durationMs } = value;
  const base = { assetId, mime, size, name };
  const kind =
    value.kind ?? (legacyImage && value.kind === undefined ? "image" : null);
  if (kind === "model") {
    return { ...base, kind };
  }
  if (kind === "audio" && positive(durationMs)) {
    return { ...base, kind, durationMs };
  }
  if (!(positive(width) && positive(height))) {
    return null;
  }
  if (kind === "image") {
    return { ...base, kind, width, height };
  }
  if (kind === "video" && positive(durationMs)) {
    return { ...base, kind, width, height, durationMs };
  }
  return null;
}

function readRequest(
  value: unknown,
  submission: SubmissionManifest,
  submittedAssets: Readonly<Record<string, string>>
): GenerationWireDraft["request"] {
  if (
    !(
      submission.outputModality !== "text" &&
      isWireRecord(value, ["version", "manifest", "assets"]) &&
      value.version === 2 &&
      isSubmissionManifest(value.manifest) &&
      canonicalJson(value.manifest) === canonicalJson(submission) &&
      Array.isArray(value.assets)
    )
  ) {
    return undefined;
  }
  const assets: { fileIndex: number; ref: GenerationInputRef }[] = [];
  const referenced = new Set<number>();
  for (const input of submission.inputs) {
    if ("fileIndex" in input) {
      referenced.add(input.fileIndex);
    }
  }
  for (const asset of value.assets) {
    if (
      !(
        isWireRecord(asset, ["fileIndex", "ref"]) &&
        asset.fileIndex === assets.length
      )
    ) {
      return undefined;
    }
    const ref = readRef(asset.ref, false);
    if (
      !(ref && referenced.has(asset.fileIndex)) ||
      ref.assetId !== submittedAssets[asset.fileIndex] ||
      (ref.kind !== "image" && ref.kind !== "video")
    ) {
      return undefined;
    }
    assets.push({ fileIndex: asset.fileIndex, ref });
  }
  if (
    submission.inputs.some(
      (input) =>
        "fileIndex" in input && assets[input.fileIndex]?.ref.kind !== input.kind
    )
  ) {
    return undefined;
  }
  return { version: 2, manifest: structuredClone(submission), assets };
}

function readSettings(
  modality: GenerationKind,
  value: unknown
): GenerationWireDraft["settings"] | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const known: Readonly<Record<string, string>> =
    GENERATION_SETTING_TYPES[modality];
  const values: [string, string | boolean | number][] = [];
  for (const [key, setting] of Object.entries(value)) {
    if (setting === undefined) {
      continue;
    }
    if (
      (Object.hasOwn(known, key) && typeof setting !== known[key]) ||
      !(
        typeof setting === "string" ||
        typeof setting === "boolean" ||
        (typeof setting === "number" && Number.isFinite(setting))
      )
    ) {
      return null;
    }
    values.push([key, setting]);
  }
  return Object.fromEntries(values);
}

export function decodeGenerationDraft(
  value: unknown,
  submission: SubmissionManifest,
  assets: Readonly<Record<string, string>>,
  originals: readonly string[]
): GenerationWireDraft | null {
  const modality = submission.outputModality;
  if (
    !(
      isWireRecord(value, [
        "modality",
        "modelRef",
        "modelName",
        "operation",
        "sequence",
        "endpoint",
        "settings",
        "operationSettings",
        "inputAssetIds",
        "inputMedia",
        "request",
        "accepted",
      ]) &&
      value.modality === modality &&
      isNonemptyString(value.modelRef) &&
      value.modelRef === submission.modelRef &&
      isNonemptyString(value.modelName) &&
      isNonemptyString(value.operation) &&
      (value.endpoint === undefined || isNonemptyString(value.endpoint))
    )
  ) {
    return null;
  }
  const settings = readSettings(modality, value.settings);
  const sequence = value.sequence;
  if (sequence !== undefined && !isGenerationSequenceTag(sequence, modality)) {
    return null;
  }
  const request =
    value.request === undefined
      ? undefined
      : readRequest(value.request, submission, assets);
  if (
    !settings ||
    ((value.request !== undefined || sequence !== undefined) && !request)
  ) {
    return null;
  }
  const { operationSettings, inputAssetIds } = value;
  const retainedHashes = new Set([...Object.values(assets), ...originals]);
  if (
    (operationSettings !== undefined &&
      !(
        Array.isArray(operationSettings) &&
        operationSettings.every(isResolvedSetting)
      )) ||
    (inputAssetIds !== undefined &&
      !(
        Array.isArray(inputAssetIds) &&
        inputAssetIds.every(
          (id) => isGenerationHash(id) && retainedHashes.has(id)
        )
      ))
  ) {
    return null;
  }
  let inputMedia: GenerationInputRef[] | undefined;
  if (value.inputMedia !== undefined) {
    if (!Array.isArray(value.inputMedia)) {
      return null;
    }
    inputMedia = [];
    const hashes = new Set(originals);
    for (const item of value.inputMedia) {
      const ref = readRef(item, true);
      if (!(ref && hashes.has(ref.assetId))) {
        return null;
      }
      inputMedia.push(ref);
    }
  }
  return {
    modality,
    modelRef: submission.modelRef,
    modelName: value.modelName,
    operation: value.operation,
    ...(sequence === undefined ? {} : { sequence: structuredClone(sequence) }),
    settings,
    ...(value.endpoint === undefined ? {} : { endpoint: value.endpoint }),
    ...(operationSettings === undefined
      ? {}
      : { operationSettings: structuredClone(operationSettings) }),
    ...(inputAssetIds === undefined
      ? {}
      : { inputAssetIds: [...inputAssetIds] }),
    ...(inputMedia === undefined ? {} : { inputMedia }),
    ...(request === undefined ? {} : { request }),
  };
}
