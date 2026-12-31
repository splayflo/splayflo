import { isGenerationAudioTakeSet } from "./generationAudioTakes";
import type {
  GenerationHistoryMedia,
  GenerationHistoryMeta,
  GenerationHistoryVersion,
} from "./generationHistoryTypes";
import { isRecord } from "./isRecord";
import { isSegmentCutoutMedia } from "./segmentCutoutMedia";

function isStoredMedia(value: unknown): value is GenerationHistoryMedia {
  if (
    !isRecord(value) ||
    typeof value.assetId !== "string" ||
    typeof value.mime !== "string" ||
    typeof value.name !== "string" ||
    typeof value.size !== "number"
  ) {
    return false;
  }
  const { kind, width, height, durationMs } = value;
  const dimensions = typeof width === "number" && typeof height === "number";
  return (
    kind === "model" ||
    (kind === "audio" && typeof durationMs === "number") ||
    ((kind === undefined || kind === "image") && dimensions) ||
    (kind === "video" && dimensions && typeof durationMs === "number")
  );
}

function isStoredGeneration(value: unknown): value is GenerationHistoryMeta {
  if (!isRecord(value)) {
    return false;
  }
  const { modality, modelRef, modelName, operation, mock, settings, endpoint } =
    value;
  return (
    (modality === "text" ||
      modality === "image" ||
      modality === "video" ||
      modality === "audio" ||
      modality === "model") &&
    typeof modelRef === "string" &&
    modelRef.length > 0 &&
    typeof modelName === "string" &&
    modelName.length > 0 &&
    typeof operation === "string" &&
    operation.length > 0 &&
    typeof mock === "boolean" &&
    isRecord(settings) &&
    (endpoint === undefined ||
      (typeof endpoint === "string" && endpoint.length > 0))
  );
}

/** Validate durable fields shared by Flow and the trusted writer, including legacy blanks. */
export function isGenerationHistoryVersion(
  value: unknown
): value is GenerationHistoryVersion<
  GenerationHistoryMedia,
  GenerationHistoryMeta
> {
  if (!isRecord(value)) {
    return false;
  }
  const {
    id,
    number,
    text,
    startedAt,
    finishedAt,
    batchId,
    launchIndex,
    media,
    audioTakes,
    gen,
  } = value;
  return (
    typeof id === "string" &&
    id.length > 0 &&
    typeof number === "number" &&
    Number.isInteger(number) &&
    number > 0 &&
    typeof text === "string" &&
    typeof startedAt === "number" &&
    Number.isFinite(startedAt) &&
    startedAt >= 0 &&
    typeof finishedAt === "number" &&
    Number.isFinite(finishedAt) &&
    finishedAt >= startedAt &&
    (batchId === undefined ||
      (typeof batchId === "string" && batchId.length > 0)) &&
    (launchIndex === undefined ||
      (typeof launchIndex === "number" &&
        Number.isInteger(launchIndex) &&
        launchIndex >= 0)) &&
    (media === undefined || isStoredMedia(media)) &&
    (audioTakes === undefined || isGenerationAudioTakeSet(audioTakes)) &&
    validSegmentPair(gen, media) &&
    isStoredGeneration(gen)
  );
}

function validSegmentPair(gen: unknown, media: unknown): boolean {
  return (
    !isRecord(gen) ||
    gen.segmentCutout === undefined ||
    (gen.modality === "image" &&
      isRecord(media) &&
      media.mime === "image/png" &&
      isSegmentCutoutMedia(gen.segmentCutout) &&
      gen.segmentCutout.width === media.width &&
      gen.segmentCutout.height === media.height)
  );
}
