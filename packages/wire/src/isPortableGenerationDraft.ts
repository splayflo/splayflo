import { GENERATION_SETTING_TYPES } from "./generationSettingTypes";
import type { GenerationKind } from "./generationTypes";
import { isAcceptedProvenance } from "./isAcceptedProvenance";
import { isGenerationSequenceTag } from "./isGenerationSequenceTag";
import { isSubmissionManifest } from "./isSubmissionManifest";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mediaKind(value: unknown, allowLegacy: boolean) {
  if (
    !isRecord(value) ||
    typeof value.assetId !== "string" ||
    typeof value.mime !== "string" ||
    typeof value.name !== "string" ||
    typeof value.size !== "number"
  ) {
    return undefined;
  }
  const kind = value.kind === undefined && allowLegacy ? "image" : value.kind;
  if (kind === "model") {
    return kind;
  }
  if (
    (kind === "audio" || kind === "video") &&
    typeof value.durationMs !== "number"
  ) {
    return undefined;
  }
  if (
    (kind === "image" || kind === "video") &&
    (typeof value.width !== "number" || typeof value.height !== "number")
  ) {
    return undefined;
  }
  return kind === "image" || kind === "video" || kind === "audio"
    ? kind
    : undefined;
}

function validRequest(value: unknown): boolean {
  if (
    !isRecord(value) ||
    value.version !== 2 ||
    !isSubmissionManifest(value.manifest) ||
    value.manifest.outputModality === "text" ||
    !Array.isArray(value.assets)
  ) {
    return false;
  }
  const kinds: ("image" | "video")[] = [];
  for (const asset of value.assets) {
    if (!isRecord(asset) || asset.fileIndex !== kinds.length) {
      return false;
    }
    const kind = mediaKind(asset.ref, false);
    if (kind !== "image" && kind !== "video") {
      return false;
    }
    kinds.push(kind);
  }
  return value.manifest.inputs.every(
    (input) =>
      (input.kind !== "image" && input.kind !== "video") ||
      kinds[input.fileIndex] === input.kind
  );
}

function validOperationSetting(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    value.key.length > 0 &&
    (typeof value.value === "string" ||
      typeof value.value === "number" ||
      typeof value.value === "boolean") &&
    (value.origin === "explicit" ||
      value.origin === "operation-default" ||
      value.origin === "generated")
  );
}

export function isPortableGenerationSettings(
  modality: GenerationKind,
  value: unknown
): boolean {
  return (
    isRecord(value) &&
    Object.entries(GENERATION_SETTING_TYPES[modality]).every(
      ([key, type]) => value[key] === undefined || typeof value[key] === type
    )
  );
}

/** Persisted display metadata accepts legacy untagged image refs and optional
 * fields from before operation contracts. New execution has a separate decoder. */
export function isPortableGenerationDraft(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const gen = value;
  const { modality } = gen;
  if (
    modality !== "text" &&
    modality !== "image" &&
    modality !== "video" &&
    modality !== "audio" &&
    modality !== "model"
  ) {
    return false;
  }
  return (
    typeof gen.modelRef === "string" &&
    gen.modelRef.length > 0 &&
    typeof gen.modelName === "string" &&
    gen.modelName.length > 0 &&
    typeof gen.operation === "string" &&
    gen.operation.length > 0 &&
    (gen.sequence === undefined ||
      (gen.request !== undefined &&
        isGenerationSequenceTag(gen.sequence, modality))) &&
    (gen.endpoint === undefined ||
      (typeof gen.endpoint === "string" && gen.endpoint.length > 0)) &&
    isPortableGenerationSettings(modality, gen.settings) &&
    (gen.operationSettings === undefined ||
      (Array.isArray(gen.operationSettings) &&
        gen.operationSettings.every(validOperationSetting))) &&
    (gen.inputAssetIds === undefined ||
      (Array.isArray(gen.inputAssetIds) &&
        gen.inputAssetIds.every(
          (id: unknown) => typeof id === "string" && id.length > 0
        ))) &&
    (gen.inputMedia === undefined ||
      (Array.isArray(gen.inputMedia) &&
        gen.inputMedia.every(
          (item: unknown) => mediaKind(item, true) !== undefined
        ))) &&
    (gen.request === undefined || validRequest(gen.request)) &&
    (gen.accepted === undefined || isAcceptedProvenance(gen.accepted))
  );
}
